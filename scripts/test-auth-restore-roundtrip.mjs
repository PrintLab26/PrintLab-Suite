// Approved fake-data round trip. Credentials remain in this process only.
import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { validateDryRun } from './backup-dry-run-validation.mjs';
import { verifyManifest } from './backup-manifest.mjs';
import { permissionsSql } from './backup-permissions.mjs';

const source = 'wfthuzatvwvcfyszyogu';
const target = 'fobffznfdhijvjuoxmde';
const cli = join(process.cwd(), 'node_modules', 'supabase', 'dist', 'supabase.js');
const cliEnv = { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' };
delete cliEnv.SUPABASE_DB_PASSWORD;
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
function keys(ref) {
  const result = JSON.parse(execFileSync(process.execPath, [cli, 'projects', 'api-keys', `--remote=${ref}`, '--reveal', '--output', 'json'], { encoding: 'utf8', env: cliEnv, stdio: ['ignore', 'pipe', 'ignore'] }));
  const service = result.find(item => item.name === 'service_role')?.api_key;
  const anon = result.find(item => item.name === 'anon')?.api_key;
  if (!service || !anon) throw new Error('Test project keys unavailable');
  return { service, anon };
}
function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const c of secret.toUpperCase().replace(/=+$/, '')) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map(part => parseInt(part, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac('sha1', key).update(counter).digest(); const offset = digest[19] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}
async function login(ref, anon, username, password) {
  const response = await fetch(`https://${ref}.supabase.co/functions/v1/username-login`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password, accessMode: 'named_remote' }) });
  const body = await response.json();
  if (!response.ok || !body.accessToken || !body.refreshToken) throw new Error('Synthetic named sign-in failed');
  return body;
}
let stage = 'preflight';
try {
  const config = JSON.parse(await readFile(join(process.env.TEMP, 'printlab-dev-backup-b1c55eb8503941f9a573d33f3fd4ad4b.json'), 'utf8'));
  if (config.projectRef !== source || config.driveLetter !== 'D' || config.label !== 'PRINTLAB') throw new Error('Fake Development USB mismatch');
  const sourceKeys = keys(source); const targetKeys = keys(target);
  const sourceUrl = `https://${source}.supabase.co`; const targetUrl = `https://${target}.supabase.co`;
  const settings = await fetch(`${targetUrl}/auth/v1/settings`, { headers: { apikey: targetKeys.anon } });
  if (!settings.ok || (await settings.json()).disable_signup !== true) throw new Error('Test target signup not confirmed disabled');
  const sourceAdmin = createClient(sourceUrl, sourceKeys.service, options);
  const sourceClient = createClient(sourceUrl, sourceKeys.anon, options);
  const targetClient = createClient(targetUrl, targetKeys.anon, options);
  const username = `test.authrestore.${randomUUID().slice(0, 8)}`;
  const password = `Synthetic ${randomBytes(24).toString('hex')}!`;
  stage = 'source account';
  const created = await sourceAdmin.auth.admin.createUser({ email: `${username}@example.invalid`, password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error('Synthetic source account creation failed');
  console.log(`Synthetic source account retained: ${username}`);
  if ((await sourceAdmin.from('user_profiles').insert({ user_id: created.data.user.id, username, normalized_username: username, display_name: 'TEST ONLY MFA restore source' })).error) throw new Error('Synthetic source profile failed');
  const initial = await login(source, sourceKeys.anon, username, password);
  if ((await sourceClient.auth.setSession({ access_token: initial.accessToken, refresh_token: initial.refreshToken })).error) throw new Error('Source session failed');
  const factor = await sourceClient.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'TEST ONLY MFA restore' });
  if (factor.error || !factor.data?.totp?.secret) throw new Error('Synthetic MFA enrollment failed');
  const secret = factor.data.totp.secret; const factorId = factor.data.id;
  if ((await sourceClient.auth.mfa.challengeAndVerify({ factorId, code: totp(secret) })).error) throw new Error('Synthetic source MFA verification failed');
  console.log('PASS: synthetic source named sign-in and MFA');
  stage = 'preserved USB backup';
  let backupOutput;
  try { backupOutput = execFileSync(process.execPath, ['scripts/test-preserved-development-backup.mjs'], { encoding: 'utf8', env: cliEnv, stdio: ['ignore', 'pipe', 'ignore'], timeout: 240000 }); }
  catch { throw new Error('Synthetic USB backup failed; preserved staging'); }
  const backupId = backupOutput.match(/verification-[0-9a-f-]{36}/)?.[0];
  if (!backupId) throw new Error('Synthetic backup identifier unavailable');
  console.log(`PASS: new synthetic USB set ${backupId}; earlier sets preserved`);
  const root = join('D:\\PrintLabSuiteBackups\\staging', backupId); const files = join(root, 'files');
  const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8')).manifest;
  if (manifest?.identifier !== backupId || manifest.version !== 2) throw new Error('Unexpected backup manifest');
  await verifyManifest(files, manifest);
  stage = 'target database restore';
  let template;
  try { template = execFileSync(process.execPath, [cli, 'db', 'dump', `--remote=${target}`, '--dry-run', '--role-only'], { encoding: 'utf8', env: cliEnv, stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch { throw new Error('Target temporary database access failed'); }
  const { credentials } = validateDryRun(template, 'roles');
  let data = await readFile(join(files, 'data.sql'), 'utf8');
  for (const table of ['buckets_vectors', 'vector_indexes']) {
    const block = new RegExp(`^COPY "storage"\\."${table}" \\([^\\r\\n]*\\) FROM stdin;\\r?\\n\\\\\\.\\r?\\n`, 'gm');
    if ([...data.matchAll(block)].length !== 1) throw new Error('Provider vector table not confirmed empty');
    data = data.replace(block, '');
  }
  data += `\nSET ROLE postgres;\n${permissionsSql(JSON.parse(await readFile(join(files, 'permissions.json'), 'utf8')))}`;
  try { execFileSync(join(config.pgBin, 'psql.exe'), ['--single-transaction', '--set=ON_ERROR_STOP=1', '--command=SET ROLE postgres', '--file', join(files, 'roles.sql'), '--file', join(files, 'schema.sql'), '--file', '-'], { env: { SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP, ...credentials }, input: data, stdio: ['pipe', 'ignore', 'pipe'], maxBuffer: 1024 * 1024 }); }
  catch { throw new Error('Synthetic database and permission restore did not commit'); }
  console.log('PASS: database and permissions restored transactionally');
  stage = 'target Storage restore';
  const targetAdmin = createClient(targetUrl, targetKeys.service, options);
  const index = JSON.parse(await readFile(join(files, 'storage', 'index.json'), 'utf8'));
  if (index.objects.length !== 1) throw new Error('Unexpected synthetic Storage inventory');
  const object = index.objects[0];
  if (object.bucket !== 'test-backup-2753435f-9b32-4a56-a51c-54486f4c26fa' || object.name !== 'synthetic-only/recovery-check.txt' || !/^object-[0-9]{10}$/.test(object.file)) throw new Error('Unexpected synthetic Storage object');
  const bytes = await readFile(join(files, 'storage', object.file));
  const before = await targetAdmin.storage.from(object.bucket).download(object.name);
  if (!before.error || ![404, '404', 'not_found', 'NoSuchKey'].includes(before.error.statusCode ?? before.error.status ?? before.error.error)) throw new Error('Target Storage file state unexpected');
  const upload = await targetAdmin.storage.from(object.bucket).upload(object.name, new Blob([bytes], { type: 'text/plain' }), { upsert: true, contentType: 'text/plain' });
  if (upload.error) throw new Error('Synthetic Storage restore failed');
  const download = await targetAdmin.storage.from(object.bucket).download(object.name);
  if (download.error || !download.data || !Buffer.from(await download.data.arrayBuffer()).equals(bytes)) throw new Error('Restored Storage bytes do not match');
  console.log('PASS: synthetic Storage bytes restored and matched');
  stage = 'restored password and MFA';
  const restored = await login(target, targetKeys.anon, username, password);
  if ((await targetClient.auth.setSession({ access_token: restored.accessToken, refresh_token: restored.refreshToken })).error) throw new Error('Restored session failed');
  const factors = await targetClient.auth.mfa.listFactors();
  if (factors.error || !factors.data?.totp?.some(item => item.id === factorId && item.status === 'verified')) throw new Error('Restored MFA factor not found');
  const verified = await targetClient.auth.mfa.challengeAndVerify({ factorId, code: totp(secret) });
  if (verified.error) throw new Error('Restored MFA challenge failed');
  console.log('PASS: original synthetic password and MFA factor worked after restore');
} catch (error) {
  console.error(`FAIL at ${stage}: ${error.message.startsWith('Command failed') ? 'provider operation failed' : error.message}`);
  process.exitCode = 1;
}
