import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { storagePolicies, storagePoliciesSql } from './restore-storage-policies.mjs';
import { prepareData } from './restore-guarded.mjs';

const migrations = join(import.meta.dirname, '..', 'supabase', 'migrations');
const normalize = text => text.replace(/\r\n/g, '\n');

test('every Storage policy in the migrations is reviewed for restore', async () => {
  const found = [];
  for (const file of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
    const sql = normalize(await readFile(join(migrations, file), 'utf8'));
    for (const match of sql.matchAll(/create\s+policy\s+"?([a-z0-9_]+)"?\s+on\s+"?storage"?\./gi)) found.push(match[1]);
  }
  assert.deepEqual(found.sort(), storagePolicies.map(policy => policy.name).sort());
});

test('reviewed statements match their migrations exactly', async () => {
  for (const policy of storagePolicies) {
    const sql = normalize(await readFile(join(migrations, policy.migration), 'utf8'));
    assert.equal(sql.split(policy.statement).length, 2, `${policy.name} differs from ${policy.migration}`);
  }
});

test('generated SQL creates, verifies and fails closed on a missing prerequisite', () => {
  const sql = storagePoliciesSql();
  assert.equal(sql.match(/^DO \$printlab_restore\$/gm).length, storagePolicies.length);
  assert.ok(sql.includes(storagePolicies[0].statement));
  assert.match(sql, /to_regprocedure\('app_private\.die_has_session\(\)'\) IS NULL/);
  assert.match(sql, /RAISE EXCEPTION 'Storage policy prerequisite missing: die_attachments_read'/);
  assert.match(sql, /RAISE EXCEPTION 'Storage policy not restored: die_attachments_read'/);
  assert.match(sql, /ARRAY\['authenticated'::pg_catalog\.regrole::pg_catalog\.oid\]/);
});

test('rejects malformed or duplicate reviewed policies', () => {
  const good = storagePolicies[0];
  for (const list of [[], null, [good, good], [{ ...good, name: 'Bad name' }], [{ ...good, bucket: "x'y" }], [{ ...good, requires: 'drop table x' }], [{ ...good, roles: [] }], [{ ...good, command: 'x' }], [{ ...good, statement: 'x $printlab_policy$ y' }]]) {
    assert.throws(() => storagePoliciesSql(list), /Reviewed Storage policies missing|Invalid reviewed Storage policy/);
  }
});

test('restore data stage applies policies after data and grants', () => {
  const grant = { kind: 'function', object_name: 'public.synthetic()', owner: 'postgres', grantee: 'postgres', grantor: 'postgres', privilege_type: 'EXECUTE', is_grantable: false };
  const permissions = { version: 1, columnGrants: 0, objectCount: 1, schemaGrants: [], defaults: [], grants: [grant] };
  const data = 'COPY "storage"."buckets_vectors" (id) FROM stdin;\n\\.\nCOPY "storage"."vector_indexes" (id) FROM stdin;\n\\.\nSELECT 1;\n';
  const out = prepareData(data, permissions);
  const role = out.indexOf('SET ROLE postgres;'), grants = out.indexOf('Restored permissions do not match backup'), policy = out.indexOf('create policy die_attachments_read');
  assert.ok(out.indexOf('SELECT 1;') < role && role < grants && grants < policy);
  assert.ok(out.trimEnd().endsWith('END $printlab_restore$;'));
});
