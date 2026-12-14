// Explicitly approved quarantined synthetic test. Do not delete target artifacts.
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const ref = 'ijkjtxgktpuumxoqhxaz';
const url = `https://${ref}.supabase.co`;
const keys = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'projects', 'api-keys', `--remote=${ref}`, '--reveal', '--output', 'json'], { encoding: 'utf8', env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }));
const service = keys.find(item => item.name === 'service_role')?.api_key;
const anon = keys.find(item => item.name === 'anon')?.api_key;
if (!service || !anon) throw new Error('Rehearsal keys unavailable');
const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
const username = `test.restore.${randomUUID().slice(0, 8)}`;
const password = `Synthetic ${randomBytes(24).toString('hex')}!`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5174', '--strictPort'], { env: { ...process.env, VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: anon }, stdio: 'ignore' });
let stage = 'server setup';
try {
  let ready = false;
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null) throw new Error('Preview server unavailable');
    try { if ((await fetch('http://127.0.0.1:5174/')).ok) { ready = true; break; } } catch { /* Wait for preview startup. */ }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  if (!ready) throw new Error('Preview server did not start');
  const settings = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anon } });
  if (!settings.ok || (await settings.json()).disable_signup !== true) throw new Error('Signup is not confirmed disabled');
  stage = 'synthetic account';
  const created = await admin.auth.admin.createUser({ email: `${username}@example.invalid`, password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error('Synthetic account creation failed');
  const userId = created.data.user.id;
  const profile = await admin.from('user_profiles').insert({ user_id: userId, username, normalized_username: username, display_name: 'TEST ONLY - restore rehearsal' });
  if (profile.error) throw new Error('Synthetic profile creation failed');
  console.log(`Synthetic rehearsal account retained: ${username}`);
  stage = 'headless browser';
  const python = join(process.env.USERPROFILE, '.agents', 'runtimes', 'webapp-testing', 'Scripts', 'python.exe');
  const result = execFileSync(python, ['scripts/test-isolated-restore-browser.py'], { input: JSON.stringify({ username, password }), encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], timeout: 90000 });
  console.log(result.trim());
} catch (error) {
  console.error(`FAIL at ${stage}: ${error.message.startsWith('Command failed') ? 'browser workflow failed' : error.message}`);
  process.exitCode = 1;
} finally {
  server.kill();
}
