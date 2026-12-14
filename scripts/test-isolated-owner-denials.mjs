// Isolated fake-data project only; owner binding and existing artifacts stay intact.
import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const ref = 'ijkjtxgktpuumxoqhxaz';
const url = `https://${ref}.supabase.co`;
const keys = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'projects', 'api-keys', `--remote=${ref}`, '--reveal', '--output', 'json'], { encoding: 'utf8', env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }));
const service = keys.find(item => item.name === 'service_role')?.api_key;
const anon = keys.find(item => item.name === 'anon')?.api_key;
if (!service || !anon) throw new Error('Isolated test keys unavailable');
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, service, options);
const client = createClient(url, anon, options);
const username = `test.recovery.nonowner.${randomUUID().slice(0, 8)}`;
const password = `Synthetic ${randomBytes(24).toString('hex')}!`;
function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.toUpperCase().replace(/=+$/, '')) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map(part => parseInt(part, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac('sha1', key).update(counter).digest(); const offset = digest[19] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}
const checks = [
  ['manage-owner-break-glass-pack', { action: 'status' }],
  ['manage-owner-break-glass-pack', { action: 'generate' }],
  ['finish-owner-break-glass', { action: 'generate', recoveryCaseId: 'aa000000-0000-4000-8000-000000000001' }],
  ['owner-break-glass-factor-proxy', { action: 'enrollment', recoveryCaseId: 'aa000000-0000-4000-8000-000000000001' }],
];
let stage = 'create synthetic non-owner';
try {
  const settings = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anon } });
  if (!settings.ok || (await settings.json()).disable_signup !== true) throw new Error('Public signup not confirmed disabled');
  const created = await admin.auth.admin.createUser({ email: `${username}@example.invalid`, password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error('Synthetic account creation failed');
  console.log(`Synthetic non-owner retained: ${username}`);
  const profile = await admin.from('user_profiles').insert({ user_id: created.data.user.id, username, normalized_username: username, display_name: 'TEST ONLY recovery non-owner' });
  if (profile.error) throw new Error('Synthetic profile creation failed');
  stage = 'named sign-in';
  const login = await fetch(`${url}/functions/v1/username-login`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password, accessMode: 'named_remote' }) });
  const tokens = await login.json();
  if (!login.ok || !tokens.accessToken || !tokens.refreshToken) throw new Error('Synthetic sign-in failed');
  if ((await client.auth.setSession({ access_token: tokens.accessToken, refresh_token: tokens.refreshToken })).error) throw new Error('Synthetic session failed');
  const runChecks = async (label) => {
    const current = await client.auth.getSession();
    if (current.error || !current.data.session) throw new Error('Synthetic session unavailable');
    for (const [endpoint, body] of checks) {
      const response = await fetch(`${url}/functions/v1/${endpoint}`, { method: 'POST', headers: { apikey: anon, Authorization: `Bearer ${current.data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (label === 'AAL2' && endpoint === 'manage-owner-break-glass-pack' && body.action === 'status' && response.status === 200) {
        const result = await response.json();
        if (result.pack !== null || Object.keys(result).length !== 1) throw new Error('Non-owner status disclosed a pack');
        continue;
      }
      if (response.status !== 403) throw new Error(`${label} non-owner denial failed at ${endpoint}: HTTP ${response.status}`);
    }
    console.log(`PASS: ${label} non-owner denied recovery actions and received no pack details`);
  };
  stage = 'AAL1 denial'; await runChecks('AAL1');
  stage = 'synthetic MFA';
  const factor = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'TEST ONLY recovery non-owner' });
  if (factor.error || !factor.data?.totp?.secret) throw new Error('Synthetic MFA enrollment failed');
  const verified = await client.auth.mfa.challengeAndVerify({ factorId: factor.data.id, code: totp(factor.data.totp.secret) });
  if (verified.error) throw new Error('Synthetic MFA verification failed');
  stage = 'AAL2 denial'; await runChecks('AAL2');
} catch (error) {
  console.error(`FAIL at ${stage}: ${error.message}`);
  process.exitCode = 1;
}
