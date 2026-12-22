import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createManifest } from './backup-manifest.mjs';
import { executeRestoreStages, inspectBackup, planDigest, prepareData, restoreObjects, restorePsqlArgs, runRestore, validateConfig, validateConfirmation, validateSignup, validateStorageIndex, validateTarget } from './restore-guarded.mjs';

const config = { driveLetter: 'D', volumeId: 'test', label: 'TEST', sourceRef: 'wfthuzatvwvcfyszyogu', targetRef: 'abcdefghijklmnopqrst', organizationId: 'abcdefghijklmnopqrst', region: 'eu-central-1', backupId: 'backup-12345678-1234-1234-1234-123456789abc', pgBin: 'test' };
const grant = { kind: 'function', object_name: 'public.synthetic()', owner: 'postgres', grantee: 'postgres', grantor: 'postgres', privilege_type: 'EXECUTE', is_grantable: false };
const permissions = { version: 1, columnGrants: 0, objectCount: 1, schemaGrants: [], defaults: [], grants: [grant] };
const sql = 'COPY "storage"."buckets_vectors" (id) FROM stdin;\n\\.\nCOPY "storage"."vector_indexes" (id) FROM stdin;\n\\.\n';

test('disables psql startup files and keeps transactional fail-closed restore settings', () => {
  const args = restorePsqlArgs('synthetic');
  assert.ok(args.includes('--no-psqlrc'));
  assert.ok(args.includes('--single-transaction'));
  assert.ok(args.includes('--set=ON_ERROR_STOP=1'));
});

test('rejects source, reserved target, unsafe identifiers and nonempty provider vectors', () => {
  validateConfig(config);
  for (const targetRef of [config.sourceRef, 'xztpwmxluqtuvglnswoc', '../bad']) assert.throws(() => validateConfig({ ...config, targetRef }));
  assert.throws(() => validateConfig({ ...config, backupId: '../other' }));
  assert.match(prepareData(sql, permissions), /Restored permissions do not match backup/);
  assert.throws(() => prepareData(sql.replace('\\.\n', 'nonempty\n\\.\n'), permissions), /not confirmed empty/);
});

test('requires exact confirmation before accessing any target', async () => {
  await assert.rejects(runRestore(config), /confirmations required/);
});

test('requires a unique active provider target in the intended organization and region', () => {
  const project = { id: config.targetRef, ref: config.targetRef, organization_id: config.organizationId, region: config.region, status: 'ACTIVE_HEALTHY' };
  validateTarget([project], config);
  validateTarget({ projects: [project] }, config);
  for (const list of [[], [project, project], [{ ...project, region: 'us-east-1' }], [{ ...project, status: 'INACTIVE' }], [{ ...project, organization_id: 'wrong' }], null]) assert.throws(() => validateTarget(list, config));
});

test('requires the exact reviewed plan and all safety acknowledgements', () => {
  const body = { targetRef: config.targetRef, backupId: config.backupId, organizationId: config.organizationId, region: config.region, manifestDigest: 'a'.repeat(64) };
  const plan = { ...body, planDigest: planDigest(body) };
  const confirmation = `RESTORE ${plan.targetRef} ${plan.backupId} ${plan.organizationId} ${plan.planDigest}`;
  validateConfirmation(plan, confirmation, 'CONFIRMED');
  assert.throws(() => validateConfirmation({ ...plan, planDigest: planDigest({ ...body, region: 'us-east-1' }) }, confirmation, 'CONFIRMED'));
  assert.throws(() => validateConfirmation(plan, confirmation, ''));
  validateSignup({ disable_signup: true, external: { anonymous_users: false } });
  for (const s of [{}, { disable_signup: false, external: { anonymous_users: false } }, { disable_signup: true, external: { anonymous_users: true } }]) assert.throws(() => validateSignup(s));
});

test('reports uncertain database and partial Storage failures without retrying', async () => {
  let databaseCalls = 0, storageCalls = 0;
  await assert.rejects(executeRestoreStages(async () => { databaseCalls++; throw new Error('database'); }, async () => { storageCalls++; }), /commit status is uncertain/);
  assert.equal(databaseCalls, 1); assert.equal(storageCalls, 0);
  await assert.rejects(executeRestoreStages(async () => { databaseCalls++; }, async () => { storageCalls++; throw new Error('storage'); }), /Database committed; Storage may be partial/);
  assert.equal(databaseCalls, 2); assert.equal(storageCalls, 1);
});

test('verifies complete backup and rejects tampering before restore', async () => {
  const base = await mkdtemp(join(tmpdir(), 'printlab-restore-test-'));
  const root = join(base, 'sets', config.backupId), files = join(root, 'files');
  await mkdir(join(files, 'storage'), { recursive: true });
  for (const name of ['roles.sql', 'schema.sql']) await writeFile(join(files, name), 'synthetic');
  await writeFile(join(files, 'data.sql'), sql);
  await writeFile(join(files, 'permissions.json'), JSON.stringify(permissions));
  await writeFile(join(files, 'storage', 'index.json'), JSON.stringify({ version: 1, buckets: [{ id: 'test' }], objects: [{ bucket: 'test', name: 'folder/a', file: 'object-0000000000' }] }));
  await writeFile(join(files, 'storage', 'object-0000000000'), 'synthetic');
  const manifest = await createManifest(files, config.backupId);
  await writeFile(join(root, 'manifest.json'), JSON.stringify({ manifest }));
  assert.equal((await inspectBackup(config, base)).index.objects.length, 1);
  await writeFile(join(files, 'storage', 'object-0000000000'), 'tampered');
  await assert.rejects(inspectBackup(config, base), /verification failed/);
});

test('rejects duplicate or unindexed objects', () => {
  const manifest = { files: [{ name: 'storage/object-0000000000' }] };
  const item = { bucket: 'test', name: 'a', file: 'object-0000000000' };
  const index = { version: 1, buckets: [{ id: 'test' }], objects: [item] };
  validateStorageIndex(index, manifest);
  assert.throws(() => validateStorageIndex({ ...index, objects: [item, item] }, manifest));
  assert.throws(() => validateStorageIndex({ ...index, objects: [] }, manifest));
});

test('restores synthetic bytes and refuses existing objects before uploading', async () => {
  const root = await mkdtemp(join(tmpdir(), 'printlab-restore-storage-'));
  await mkdir(join(root, 'storage'));
  await writeFile(join(root, 'storage', 'object-0000000000'), 'synthetic');
  const index = { objects: [{ bucket: 'test', name: 'file', file: 'object-0000000000' }] };
  let contents = null, uploads = 0;
  const storage = { from: () => ({ download: async () => contents ? { data: new Blob([contents]) } : { error: { status: 404 } }, upload: async (_name, blob) => { uploads++; contents = Buffer.from(await blob.arrayBuffer()); return {}; } }) };
  await restoreObjects(storage, root, index);
  assert.equal(uploads, 1);
  await assert.rejects(restoreObjects(storage, root, index), /absence not confirmed/);
  assert.equal(uploads, 1);
});

test('uploads each object with its recorded type on the Blob', async () => {
  const root = await mkdtemp(join(tmpdir(), 'printlab-restore-types-'));
  await mkdir(join(root, 'storage'));
  await writeFile(join(root, 'storage', 'object-0000000000'), '%PDF-synthetic');
  await writeFile(join(root, 'storage', 'object-0000000001'), 'untyped');
  const index = { objects: [
    { bucket: 'limited', name: 'a.pdf', file: 'object-0000000000', metadata: { mimetype: 'application/pdf' } },
    { bucket: 'open', name: 'b', file: 'object-0000000001' },
  ] };
  const stored = new Map(), types = new Map();
  const storage = { from: bucket => ({
    download: async name => stored.has(bucket + name) ? { data: new Blob([stored.get(bucket + name)]) } : { error: { statusCode: '404' } },
    upload: async (name, blob, options) => { types.set(name, [blob.type, options.contentType]); stored.set(bucket + name, Buffer.from(await blob.arrayBuffer())); return {}; },
  }) };
  await restoreObjects(storage, root, index);
  assert.deepEqual(types.get('a.pdf'), ['application/pdf', 'application/pdf']);
  assert.deepEqual(types.get('b'), ['application/octet-stream', 'application/octet-stream']);
});

test('stops before uploading when absence cannot be verified', async () => {
  let uploads = 0;
  const storage = { from: () => ({ download: async () => ({ error: { status: 403 } }), upload: async () => { uploads++; return {}; } }) };
  await assert.rejects(restoreObjects(storage, 'unused', { objects: [{ bucket: 'test', name: 'file', file: 'object-0000000000' }] }), /absence not confirmed/);
  assert.equal(uploads, 0);
});

test('stops if an object appears after preflight or a download differs', async () => {
  const root = await mkdtemp(join(tmpdir(), 'printlab-restore-failure-'));
  await mkdir(join(root, 'storage'));
  await writeFile(join(root, 'storage', 'object-0000000000'), 'synthetic');
  const index = { objects: [{ bucket: 'test', name: 'file', file: 'object-0000000000' }] };
  let calls = 0, uploads = 0;
  const changed = { from: () => ({ download: async () => ++calls === 1 ? { error: { status: 404 } } : { data: new Blob(['existing']) }, upload: async () => { uploads++; return {}; } }) };
  await assert.rejects(restoreObjects(changed, root, index), /state changed/);
  assert.equal(uploads, 0);
  calls = 0;
  const mismatch = { from: () => ({ download: async () => ++calls <= 2 ? { error: { status: 404 } } : { data: new Blob(['different']) }, upload: async () => ({}) }) };
  await assert.rejects(restoreObjects(mismatch, root, index), /verification failed/);
});
