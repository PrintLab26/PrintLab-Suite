import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validateDryRun } from './backup-dry-run-validation.mjs';

// Restore only explicitly supported app-owned object ACLs; unknown grantors,
// grantees, column grants, and owners cause a visible stop rather than loss.
// acldefault object types: 'f' function, 'r' table, 's' sequence ('S' is a
// foreign server and would under-report a sequence owner's default rights).
export const permissionsQuery = `with objects as (
select 'function' kind,format('%I.%I(%s)',n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)) object_name,pg_get_userbyid(p.proowner) owner,coalesce(p.proacl,acldefault('f',p.proowner)) acl from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','app_private') and p.prokind='f'
union all select case when c.relkind='S' then 'sequence' else 'table' end,format('%I.%I',n.nspname,c.relname),pg_get_userbyid(c.relowner),coalesce(c.relacl,acldefault(case when c.relkind='S' then 's'::"char" else 'r'::"char" end,c.relowner)) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','app_private') and c.relkind in ('r','p','v','m','S'))
select o.kind,o.object_name,o.owner,case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end grantee,pg_get_userbyid(a.grantor) grantor,a.privilege_type,a.is_grantable from objects o cross join lateral aclexplode(o.acl) a order by 1,2,3,4,5,6,7`;
export const columnGrantQuery = `select count(*)::integer from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','app_private') and a.attacl is not null`;
export const objectCountQuery = `select ((select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','app_private') and p.prokind='f') + (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','app_private') and c.relkind in ('r','p','v','m','S')))::integer`;
export const schemaPermissionsQuery = `select n.nspname as schema,pg_get_userbyid(n.nspowner) as owner,case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end grantee,pg_get_userbyid(a.grantor) grantor,a.privilege_type,a.is_grantable from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a where n.nspname in ('public','app_private') order by 1,2,3,4,5,6`;
export const defaultPermissionsQuery = `select coalesce(n.nspname,'<global>') as schema,pg_get_userbyid(d.defaclrole) as owner,d.defaclobjtype::text kind,d.defaclacl::text acl from pg_default_acl d left join pg_namespace n on n.oid=d.defaclnamespace where pg_get_userbyid(d.defaclrole)='postgres' and (n.nspname in ('public','app_private') or d.defaclnamespace=0) order by 1,2,3,4`;
const roles = new Set(['PUBLIC', 'anon', 'authenticated', 'service_role', 'postgres']);
const types = { function: 'FUNCTION', table: 'TABLE', sequence: 'SEQUENCE' };
const privileges = new Set(['EXECUTE', 'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN', 'USAGE']);

export function permissionsSql(snapshot) {
  if (snapshot?.version !== 1 || !Array.isArray(snapshot.grants) || !snapshot.grants.length || snapshot.columnGrants !== 0 || !Number.isSafeInteger(snapshot.objectCount) || !Array.isArray(snapshot.schemaGrants) || !Array.isArray(snapshot.defaults)) throw new Error('Unsupported or empty permissions snapshot');
  const objects = new Map();
  for (const row of snapshot.grants) {
    if (!types[row.kind] || !roles.has(row.grantee) || row.owner !== 'postgres' || row.grantor !== 'postgres' || !privileges.has(row.privilege_type) || typeof row.is_grantable !== 'boolean' || typeof row.object_name !== 'string' || !/^(public|app_private)\./.test(row.object_name) || /[;\r\n]|--|\/\*/.test(row.object_name)) throw new Error('Unsupported permissions entry');
    const key = `${row.kind}|${row.object_name}`;
    if (!objects.has(key)) objects.set(key, row);
  }
  if (objects.size !== snapshot.objectCount) throw new Error('Permissions snapshot does not cover every object');
  const lines = [...objects.values()].map(row => `REVOKE ALL PRIVILEGES ON ${types[row.kind]} ${row.object_name} FROM PUBLIC, anon, authenticated, service_role;`);
  for (const row of snapshot.grants) {
    if (row.grantee === 'postgres') continue;
    const grantee = row.grantee === 'PUBLIC' ? 'PUBLIC' : `"${row.grantee}"`;
    lines.push(`GRANT ${row.privilege_type} ON ${types[row.kind]} ${row.object_name} TO ${grantee}${row.is_grantable ? ' WITH GRANT OPTION' : ''};`);
  }
  // Assert the restored direct grants equal the captured snapshot before commit.
  const expected = JSON.stringify(snapshot.grants);
  const expectedSchemas = JSON.stringify(snapshot.schemaGrants);
  const expectedDefaults = JSON.stringify(snapshot.defaults);
  if ([expected, expectedSchemas, expectedDefaults].some(value => value.includes('$permission_snapshot$') || value.includes('$check$'))) throw new Error('Unsafe permissions snapshot');
  lines.push(`DO $check$ DECLARE actual jsonb; schemas jsonb; defaults jsonb; column_count integer; object_count integer; BEGIN SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.kind,t.object_name,t.owner,t.grantee,t.grantor,t.privilege_type,t.is_grantable),'[]'::jsonb) INTO actual FROM (${permissionsQuery}) t; SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.schema,s.owner,s.grantee,s.grantor,s.privilege_type,s.is_grantable),'[]'::jsonb) INTO schemas FROM (${schemaPermissionsQuery}) s; SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.schema,d.owner,d.kind,d.acl),'[]'::jsonb) INTO defaults FROM (${defaultPermissionsQuery}) d; SELECT (${columnGrantQuery}) INTO column_count; SELECT (${objectCountQuery}) INTO object_count; IF actual <> $permission_snapshot$${expected}$permission_snapshot$::jsonb OR schemas <> $permission_snapshot$${expectedSchemas}$permission_snapshot$::jsonb OR defaults <> $permission_snapshot$${expectedDefaults}$permission_snapshot$::jsonb OR column_count <> 0 OR object_count <> ${snapshot.objectCount} THEN RAISE EXCEPTION 'Restored permissions do not match backup'; END IF; END $check$;`);
  return lines.join('\n') + '\n';
}

export async function capturePermissions({ cli, projectRef, pgBin, output }) {
  const env = { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' };
  delete env.SUPABASE_DB_PASSWORD;
  let dryRun;
  try { dryRun = execFileSync(process.execPath, [cli, 'db', 'dump', `--remote=${projectRef}`, '--dry-run', '--role-only'], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1024 * 1024 }); }
  catch { throw new Error('Cannot obtain permissions snapshot connection'); }
  const { credentials } = validateDryRun(dryRun, 'roles');
  const psqlEnv = { SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP, ...credentials };
  let result;
  try {
    const query = `select json_build_object('version',1,'columnGrants',(${columnGrantQuery}),'objectCount',(${objectCountQuery}),'grants',coalesce((select json_agg(t) from (${permissionsQuery}) t),'[]'::json),'schemaGrants',coalesce((select json_agg(s) from (${schemaPermissionsQuery}) s),'[]'::json),'defaults',coalesce((select json_agg(d) from (${defaultPermissionsQuery}) d),'[]'::json))`;
    result = execFileSync(join(pgBin, 'psql.exe'), ['--no-psqlrc', '--tuples-only', '--no-align', '--set=ON_ERROR_STOP=1', '--command', query], { encoding: 'utf8', env: psqlEnv, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 4 * 1024 * 1024 });
  } catch { throw new Error('Permissions snapshot query failed'); }
  const snapshot = JSON.parse(result.trim());
  permissionsSql(snapshot); // Refuse to save a snapshot this restore cannot reproduce.
  await writeFile(output, JSON.stringify(snapshot), { flag: 'wx' });
}
