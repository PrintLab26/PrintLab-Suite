// Isolated synthetic rehearsal. Credentials remain in memory; no cleanup.
import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { createClient } from '@supabase/supabase-js';

const ref = 'fobffznfdhijvjuoxmde'; const url = `https://${ref}.supabase.co`;
const keys = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'projects', 'api-keys', `--remote=${ref}`, '--reveal', '--output', 'json'], { encoding: 'utf8', env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }));
const service = keys.find(item => item.name === 'service_role')?.api_key;
const anon = keys.find(item => item.name === 'anon')?.api_key;
if (!service || !anon) throw new Error('Isolated test keys unavailable');
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, service, options); const client = createClient(url, anon, options);
const username = `test.owner.recovery.${randomUUID().slice(0, 8)}`;
const initialPassword = `Synthetic ${randomBytes(24).toString('hex')}!`;
function check(value, message) { if (!value) throw new Error(message); }
function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const c of secret.toUpperCase().replace(/=+$/, '')) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map(part => parseInt(part, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac('sha1', key).update(counter).digest(); const offset = digest[19] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}
async function request(name, body, token) {
  const response = await fetch(`${url}/functions/v1/${name}`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}
async function token() { return (await client.auth.getSession()).data.session?.access_token; }
async function login(password) { return request('username-login', { username, password, accessMode: 'named_remote' }); }
async function setSession(body) { check(!(await client.auth.setSession({ access_token: body.accessToken, refresh_token: body.refreshToken })).error, 'Session setup failed'); }
let stage = 'synthetic owner setup';
try {
  const created = await admin.auth.admin.createUser({ email: `${username}@example.invalid`, password: initialPassword, email_confirm: true });
  check(!created.error && created.data.user, 'Synthetic account creation failed');
  const userId = created.data.user.id;
  console.log(`Synthetic owner fixture retained: ${username}; user reference ${userId}`);
  check(!(await admin.from('user_profiles').insert({ user_id: userId, username, normalized_username: username, display_name: 'TEST ONLY auth restore owner' })).error, 'Synthetic profile failed');
  check(!(await admin.from('user_permissions').insert({ user_id: userId, permission_code: 'users.manage' })).error, 'Synthetic owner permission failed');
  const signedIn = await login(initialPassword); check(signedIn.status === 200 && signedIn.body.accessToken, 'Synthetic sign-in failed'); await setSession(signedIn.body);
  const factor = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'TEST ONLY synthetic owner' });
  check(!factor.error && factor.data?.totp?.secret, 'Initial MFA enrollment failed');
  check(!(await client.auth.mfa.challengeAndVerify({ factorId: factor.data.id, code: totp(factor.data.totp.secret) })).error, 'Initial MFA verification failed');
  console.log('READY: synthetic owner has verified MFA; designated-owner binding has not been changed');
  const input = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await input.question('Waiting for separately approved owner binding.\n'); input.close();
  check(answer === 'BINDING_VERIFIED', 'Owner binding was not approved and verified');
  stage = 'synthetic pack setup';
  const initial = await request('manage-owner-break-glass-pack', { action: 'generate' }, await token());
  check(initial.status === 200 && initial.body.packId && initial.body.packIdentifier && initial.body.recoveryKey, 'Pack generation failed');
  const confirmed = await request('manage-owner-break-glass-pack', { action: 'confirm', packId: initial.body.packId }, await token());
  check(confirmed.status === 200 && confirmed.body.confirmed, 'Pack confirmation failed');
  stage = 'synthetic recovery start';
  const requestBody = { username, packIdentifier: initial.body.packIdentifier, recoveryKey: initial.body.recoveryKey };
  const recovery = await request('start-owner-break-glass', requestBody);
  check(recovery.status === 200 && recovery.body.capability, 'Recovery start failed');
  const replay = await request('start-owner-break-glass', requestBody);
  check(replay.status !== 200, 'Recovery pack replay accepted');
  const previousAccess = await client.rpc('get_my_access_context');
  check(!previousAccess.error && previousAccess.data?.length === 0, 'Previous session retained access');
  stage = 'password recovery';
  const weak = await request('complete-owner-break-glass-password', { capability: recovery.body.capability, password: 'short' });
  check(weak.status === 400 && weak.body.code === 'PASSWORD_TOO_SHORT', 'Weak password was not denied');
  const replacementPassword = `Synthetic ${randomBytes(24).toString('hex')}!`;
  const replaced = await request('complete-owner-break-glass-password', { capability: recovery.body.capability, password: replacementPassword });
  check(replaced.status === 200 && replaced.body.completed, 'Password replacement failed');
  const replayPassword = await request('complete-owner-break-glass-password', { capability: recovery.body.capability, password: replacementPassword });
  check(replayPassword.status !== 200, 'Password capability replay accepted');
  const recoveryLogin = await login(replacementPassword);
  check(recoveryLogin.status === 200 && recoveryLogin.body.ownerBreakGlassRequired && recoveryLogin.body.recoveryCaseId, 'Recovery-only sign-in failed');
  await setSession(recoveryLogin.body);
  const recoveryAccess = await client.rpc('get_my_access_context');
  check(!recoveryAccess.error && recoveryAccess.data?.length === 0, 'Recovery-only session gained ordinary access');
  stage = 'replacement MFA';
  const enrollment = await request('owner-break-glass-factor-proxy', { action: 'enrollment', recoveryCaseId: recoveryLogin.body.recoveryCaseId }, await token());
  check(enrollment.status === 200 && enrollment.body.id && enrollment.body.totp?.secret, 'Replacement MFA enrollment failed');
  const wrongCode = totp(enrollment.body.totp.secret) === '000000' ? '999999' : '000000';
  const bad = await request('owner-break-glass-factor-proxy', { action: 'verification', recoveryCaseId: recoveryLogin.body.recoveryCaseId, factorId: enrollment.body.id, code: wrongCode }, await token());
  check(bad.status !== 200, 'Invalid MFA code accepted');
  const verified = await request('owner-break-glass-factor-proxy', { action: 'verification', recoveryCaseId: recoveryLogin.body.recoveryCaseId, factorId: enrollment.body.id, code: totp(enrollment.body.totp.secret) }, await token());
  check(verified.status === 200 && verified.body.accessToken && verified.body.refreshToken, 'Replacement MFA verification failed'); await setSession(verified.body);
  stage = 'replacement pack';
  const replacement = await request('finish-owner-break-glass', { action: 'generate', recoveryCaseId: recoveryLogin.body.recoveryCaseId }, await token());
  check(replacement.status === 200 && replacement.body.packId, 'Replacement pack failed');
  const finished = await request('finish-owner-break-glass', { action: 'confirm', recoveryCaseId: recoveryLogin.body.recoveryCaseId, factorId: enrollment.body.id, packId: replacement.body.packId }, await token());
  check(finished.status === 200 && finished.body.completed, 'Recovery completion failed');
  const fresh = await login(replacementPassword);
  check(fresh.status === 200 && fresh.body.accessToken && !fresh.body.ownerBreakGlassRequired, 'Fresh named sign-in failed');
  console.log('PASS: synthetic owner pack, recovery denial, password replacement, MFA replacement, replacement pack and fresh sign-in');
} catch (error) {
  console.error(`FAIL at ${stage}: ${error.message}`);
  process.exitCode = 1;
}
