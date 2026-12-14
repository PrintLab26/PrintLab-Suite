// Owner-authorized isolated fake-data rehearsal. No cleanup or production release.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { verifyManifest } from './backup-manifest.mjs';
import { validateDryRun } from './backup-dry-run-validation.mjs';
import { permissionsSql } from './backup-permissions.mjs';

// Draft remains disabled until the exact restore is separately approved.
const target = 'odrbsxryocpyuolrrejs';
const restoreApproved = false;
if (!restoreApproved) throw new Error('Slot-2 restore has not been approved.');
const source = 'wfthuzatvwvcfyszyogu';
const id = 'backup-bda7a217-7a0c-4f8a-9e3b-b4359bcd7027';
const config = JSON.parse(await readFile(join(process.env.TEMP, 'printlab-dev-backup-b1c55eb8503941f9a573d33f3fd4ad4b.json'), 'utf8'));
if (config.projectRef !== source || config.driveLetter !== 'D' || config.label !== 'PRINTLAB') throw new Error('Fake Development USB configuration mismatch');
execFileSync('powershell.exe', ['-NoProfile', '-File', 'scripts/check-backup-drive.ps1', '-DriveLetter', 'D', '-ExpectedVolumeId', config.volumeId, '-ExpectedLabel', config.label], { stdio: 'ignore' });
const root = join('D:\\PrintLabSuiteBackups\\sets', id);
const files = join(root, 'files');
const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8')).manifest;
if (manifest?.identifier !== id || manifest.version !== 2) throw new Error('Unexpected backup manifest');
await verifyManifest(files, manifest);
const cliEnv = { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' };
delete cliEnv.SUPABASE_DB_PASSWORD;
let template;
try { template = execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'db', 'dump', `--remote=${target}`, '--dry-run', '--role-only'], { encoding: 'utf8', env: cliEnv, stdio: ['ignore', 'pipe', 'ignore'] }); }
catch { throw new Error('Could not obtain temporary test-target connection'); }
const { credentials } = validateDryRun(template, 'roles');
let data = await readFile(join(files, 'data.sql'), 'utf8');
for (const table of ['buckets_vectors', 'vector_indexes']) {
  const block = new RegExp(`^COPY "storage"\\."${table}" \\([^\\r\\n]*\\) FROM stdin;\\r?\\n\\\\\\.\\r?\\n`, 'gm');
  if ([...data.matchAll(block)].length !== 1) throw new Error('Provider vector table not confirmed empty');
  data = data.replace(block, '');
}
data += `\nSET ROLE postgres;\n${permissionsSql(JSON.parse(await readFile(join(files, 'permissions.json'), 'utf8')))}`;
const env = { SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP, ...credentials };
const preflight = `DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','app_private') AND c.relkind IN ('r','p','v','m'))
    OR EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','app_private'))
    OR EXISTS (SELECT 1 FROM auth.users) OR EXISTS (SELECT 1 FROM storage.buckets) OR EXISTS (SELECT 1 FROM storage.objects)
  THEN RAISE EXCEPTION 'Restore target is not empty'; END IF;
END $$;`;
try {
  execFileSync(join(config.pgBin, 'psql.exe'), ['--single-transaction', '--set=ON_ERROR_STOP=1', '--command=SET ROLE postgres', '--command', preflight, '--file', join(files, 'roles.sql'), '--file', join(files, 'schema.sql'), '--file', '-'], { env, input: data, stdio: ['pipe', 'ignore', 'pipe'], maxBuffer: 1024 * 1024 });
  console.log('PASS: database and permission snapshot restored transactionally to the isolated test project');
} catch (error) {
  const message = String(error.stderr || '');
  const reason = /Restore target is not empty/i.test(message) ? 'target not empty' : /Restored permissions do not match backup/i.test(message) ? 'permissions mismatch' : /permission denied|must be superuser/i.test(message) ? 'permission denied' : /already exists/i.test(message) ? 'object already exists' : /does not exist/i.test(message) ? 'required object missing' : 'unclassified SQL error';
  console.error(`FAIL: database restore did not commit (${reason}); preserve target for investigation`);
  process.exitCode = 1;
}
