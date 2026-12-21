// Isolated test restores only. Never delete or overwrite a backup set.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { verifyManifest } from './backup-manifest.mjs';
import { permissionsSql } from './backup-permissions.mjs';
import { validateDryRun } from './backup-dry-run-validation.mjs';
import { storagePoliciesSql } from './restore-storage-policies.mjs';

const blockedProjects = new Set(['wfthuzatvwvcfyszyogu', 'xztpwmxluqtuvglnswoc']);
export const emptyTargetSql = `DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','app_private') AND c.relkind IN ('r','p','v','m','S'))
 OR EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','app_private'))
 OR EXISTS (SELECT 1 FROM auth.users) OR EXISTS (SELECT 1 FROM storage.buckets) OR EXISTS (SELECT 1 FROM storage.objects)
 THEN RAISE EXCEPTION 'Restore target is not empty'; END IF; END $$;`;
export function restorePsqlArgs(files) {
  return ['--no-psqlrc', '--single-transaction', '--set=ON_ERROR_STOP=1', '--command=SET ROLE postgres', '--command', emptyTargetSql, '--file', join(files, 'roles.sql'), '--file', join(files, 'schema.sql'), '--file', '-'];
}

export function validateConfig(config) {
  if (!config || !/^[a-z]$/i.test(config.driveLetter || '') || !config.volumeId || !config.label || !/^[a-z0-9]{20}$/.test(config.sourceRef || '') || !/^[a-z0-9]{20}$/.test(config.targetRef || '') || !/^[a-z0-9]{20}$/.test(config.organizationId || '') || !/^[a-z]{2}-[a-z]+-[0-9]$/.test(config.region || '') || blockedProjects.has(config.targetRef) || config.sourceRef === config.targetRef || !/^backup-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(config.backupId || '') || typeof config.pgBin !== 'string' || !config.pgBin) throw new Error('Invalid source, target or restore configuration');
}

export function validateTarget(projects, config) {
  if (!Array.isArray(projects) && Array.isArray(projects?.projects)) projects = projects.projects;
  if (!Array.isArray(projects)) throw new Error('Provider project lookup failed');
  const found = projects.filter(p => p.id === config.targetRef && p.ref === config.targetRef);
  if (found.length !== 1 || found[0].organization_id !== config.organizationId || found[0].region !== config.region || found[0].status !== 'ACTIVE_HEALTHY') throw new Error('Target identity, organization, region or status mismatch');
}
export function planDigest(plan) { return createHash('sha256').update(JSON.stringify(plan)).digest('hex'); }
export function validateConfirmation(plan, confirmation, acknowledgements) {
  const expected = `RESTORE ${plan.targetRef} ${plan.backupId} ${plan.organizationId} ${plan.planDigest}`;
  if (confirmation !== expected || acknowledgements !== 'CONFIRMED') throw new Error('Exact plan and safety confirmations required');
}
export function validateSignup(settings) {
  if (settings?.disable_signup !== true || settings?.external?.anonymous_users !== false) throw new Error('Public signup or anonymous sign-in not confirmed disabled');
}
export async function executeRestoreStages(database, storage) {
  try { await database(); }
  catch { throw new Error('Database restore failed or commit status is uncertain; preserve and inspect target before retrying'); }
  try { await storage(); }
  catch { throw new Error('Database committed; Storage may be partial. Preserve and inspect target before retrying'); }
}

export function prepareData(data, permissions) {
  for (const table of ['buckets_vectors', 'vector_indexes']) {
    const block = new RegExp(`^COPY "storage"\\."${table}" \\([^\\r\\n]*\\) FROM stdin;\\r?\\n\\\\\\.\\r?\\n`, 'gm');
    if ([...data.matchAll(block)].length !== 1) throw new Error('Provider vector table not confirmed empty');
    data = data.replace(block, '');
  }
  // Storage policies are not in the schema export; re-create the reviewed ones
  // inside the same database transaction and verify them before commit.
  return `${data}\nSET ROLE postgres;\n${permissionsSql(permissions)}\n${storagePoliciesSql()}`;
}

export function validateStorageIndex(index, manifest) {
  if (index?.version !== 1 || !Array.isArray(index.buckets) || !Array.isArray(index.objects)) throw new Error('Invalid Storage index');
  const buckets = new Set(), paths = new Set(), files = new Set();
  for (const bucket of index.buckets) {
    if (typeof bucket.id !== 'string' || !bucket.id || buckets.has(bucket.id)) throw new Error('Invalid Storage bucket');
    buckets.add(bucket.id);
  }
  for (const object of index.objects) {
    if (!buckets.has(object.bucket) || typeof object.name !== 'string' || !object.name || !/^object-[0-9]{10}$/.test(object.file || '') || paths.has(JSON.stringify([object.bucket, object.name])) || files.has(object.file) || !manifest.files.some(f => f.name === `storage/${object.file}`)) throw new Error('Invalid Storage object');
    paths.add(JSON.stringify([object.bucket, object.name])); files.add(object.file);
  }
  if (manifest.files.filter(f => /^storage\/object-/.test(f.name)).length !== files.size) throw new Error('Storage inventory incomplete');
  return index;
}

export async function inspectBackup(config, base) {
  validateConfig(config);
  const root = join(base, 'sets', config.backupId);
  for (const dir of [base, join(base, 'sets'), root, join(root, 'files')]) if ((await lstat(dir)).isSymbolicLink()) throw new Error('Backup path contains a link');
  const actual = await realpath(root), expected = resolve(base, 'sets', config.backupId);
  if (actual.toLowerCase() !== expected.toLowerCase()) throw new Error('Unexpected backup path');
  const files = join(root, 'files');
  const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8')).manifest;
  if (manifest?.identifier !== config.backupId || manifest.version !== 2) throw new Error('Version-2 backup required');
  await verifyManifest(files, manifest);
  const index = validateStorageIndex(JSON.parse(await readFile(join(files, 'storage', 'index.json'), 'utf8')), manifest);
  const data = prepareData(await readFile(join(files, 'data.sql'), 'utf8'), JSON.parse(await readFile(join(files, 'permissions.json'), 'utf8')));
  return { files, manifest, index, data };
}

export async function restoreObjects(storage, files, index) {
  for (const item of index.objects) {
    const api = storage.from(item.bucket);
    const check = await api.download(item.name);
    if (!check.error || ![404, '404', 'not_found', 'NoSuchKey'].includes(check.error.statusCode ?? check.error.status ?? check.error.error)) throw new Error('Object absence not confirmed; restore stopped');
  }
  for (const item of index.objects) {
    const api = storage.from(item.bucket), bytes = await readFile(join(files, 'storage', item.file));
    const check = await api.download(item.name);
    if (!check.error || ![404, '404', 'not_found', 'NoSuchKey'].includes(check.error.statusCode ?? check.error.status ?? check.error.error)) throw new Error('Object state changed; restore stopped');
    // Metadata was restored with the database, so upsert is required. Exclusive
    // target access is mandatory: the absence check is not an atomic lock.
    // storage-js sends a Blob as form data and ignores the contentType option,
    // so the recorded type must be on the Blob itself (buckets may limit types).
    const contentType = item.metadata?.mimetype || 'application/octet-stream';
    const uploaded = await api.upload(item.name, new Blob([bytes], { type: contentType }), { upsert: true, contentType });
    if (uploaded.error) throw new Error('Storage upload failed; preserve target for investigation');
    const downloaded = await api.download(item.name);
    if (downloaded.error || !downloaded.data || !Buffer.from(await downloaded.data.arrayBuffer()).equals(bytes)) throw new Error('Storage verification failed; preserve target for investigation');
  }
}

function cliEnvironment() { const env = { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' }; delete env.SUPABASE_DB_PASSWORD; return env; }
function verifyTarget(config) {
  let projects;
  try { projects = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'projects', 'list', '--output-format', 'json'], { encoding: 'utf8', env: cliEnvironment(), stdio: ['ignore', 'pipe', 'ignore'] })); }
  catch { throw new Error('Provider project lookup failed'); }
  validateTarget(projects, config);
}
function checkDrive(config) {
  execFileSync('powershell.exe', ['-NoProfile', '-File', 'scripts/check-backup-drive.ps1', '-DriveLetter', config.driveLetter, '-ExpectedVolumeId', config.volumeId, '-ExpectedLabel', config.label], { stdio: 'ignore' });
}
export async function makePlan(config) {
  validateConfig(config);
  if (process.platform !== 'win32') throw new Error('Windows is required');
  verifyTarget(config); checkDrive(config);
  const base = `${config.driveLetter.toUpperCase()}:\\PrintLabSuiteBackups`;
  const backup = await inspectBackup(config, base);
  const plan = { sourceRef: config.sourceRef, targetRef: config.targetRef, organizationId: config.organizationId, region: config.region, backupId: config.backupId, manifestDigest: createHash('sha256').update(JSON.stringify(backup.manifest)).digest('hex'), storageObjects: backup.index.objects.length };
  return { ...plan, planDigest: planDigest(plan) };
}
export async function runRestore(config) {
  validateConfig(config);
  if (process.platform !== 'win32' || !process.env.PRINTLAB_RESTORE_CONFIRM || process.env.PRINTLAB_RESTORE_ACK !== 'CONFIRMED') throw new Error('Exact plan and safety confirmations required');
  const plan = await makePlan(config);
  validateConfirmation(plan, process.env.PRINTLAB_RESTORE_CONFIRM, process.env.PRINTLAB_RESTORE_ACK);
  const base = `${config.driveLetter.toUpperCase()}:\\PrintLabSuiteBackups`;
  const backup = await inspectBackup(config, base);
  if (createHash('sha256').update(JSON.stringify(backup.manifest)).digest('hex') !== plan.manifestDigest) throw new Error('Backup manifest changed');
  const cli = 'node_modules/supabase/dist/supabase.js';
  const cliEnv = cliEnvironment();
  const template = execFileSync(process.execPath, [cli, 'db', 'dump', `--remote=${config.targetRef}`, '--dry-run', '--role-only'], { encoding: 'utf8', env: cliEnv, stdio: ['ignore', 'pipe', 'ignore'] });
  const { credentials } = validateDryRun(template, 'roles');
  const keys = JSON.parse(execFileSync(process.execPath, [cli, 'projects', 'api-keys', `--remote=${config.targetRef}`, '--reveal', '--output', 'json'], { encoding: 'utf8', env: cliEnv, stdio: ['ignore', 'pipe', 'ignore'] }));
  const key = keys.find(item => item.name === 'service_role')?.api_key;
  const publicKey = keys.find(item => item.name === 'anon')?.api_key;
  if (!key || !publicKey) throw new Error('Target access unavailable');
  let settings;
  try { const response = await fetch(`https://${config.targetRef}.supabase.co/auth/v1/settings`, { headers: { apikey: publicKey } }); if (!response.ok) throw new Error('unavailable'); settings = await response.json(); }
  catch { throw new Error('Target signup settings unavailable'); }
  validateSignup(settings); verifyTarget(config);
  const storage = createClient(`https://${config.targetRef}.supabase.co`, key, { auth: { persistSession: false, autoRefreshToken: false } }).storage;
  const env = { SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP, ...credentials };
  await executeRestoreStages(async () => {
    execFileSync(join(config.pgBin, 'psql.exe'), restorePsqlArgs(backup.files), { env, input: backup.data, stdio: ['pipe', 'ignore', 'pipe'], maxBuffer: 1024 * 1024 });
  }, async () => { await restoreObjects(storage, backup.files, backup.index); });
  return { objects: backup.index.objects.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (!['plan', 'restore'].includes(process.argv[2]) || !process.argv[3]) throw new Error('Use plan or restore with a configuration path');
    const config = JSON.parse(await readFile(resolve(process.argv[3]), 'utf8'));
    if (process.argv[2] === 'plan') { console.log(JSON.stringify(await makePlan(config))); process.exitCode = 0; }
    else {
    const result = await runRestore(config);
    console.log(`Database and ${result.objects} Storage objects restored and verified; application recovery still needs verification.`);
    }
  } catch (error) { console.error(`Restore stopped: ${error.message}`); process.exitCode = 1; }
}
