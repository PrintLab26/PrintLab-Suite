// Owner-authorized synthetic fixture only; target remains quarantined.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const target = 'xztpwmxluqtuvglnswoc';
const id = '2753435f-9b32-4a56-a51c-54486f4c26fa';
const bucket = `test-backup-${id}`;
const name = 'synthetic-only/recovery-check.txt';
const root = join('D:\\PrintLabSuiteBackups\\staging', `storage-test-${id}`);
const index = JSON.parse(await readFile(join(root, 'index.json'), 'utf8'));
const item = index.objects.find(entry => entry.bucket === bucket && entry.name === name);
if (!item || !/^object-[0-9]{10}$/.test(item.file)) throw new Error('Synthetic fixture missing');
const bytes = await readFile(join(root, item.file));
if (bytes.toString('utf8') !== `PRINTLAB SYNTHETIC STORAGE RECOVERY TEST ${id}\n`) throw new Error('Synthetic fixture verification failed');
const keys = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'projects', 'api-keys', `--remote=${target}`, '--reveal', '--output', 'json'], { encoding: 'utf8', env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }));
const key = keys.find(entry => entry.name === 'service_role')?.api_key;
if (!key) throw new Error('Target Storage credential unavailable');
const storage = createClient(`https://${target}.supabase.co`, key, { auth: { persistSession: false, autoRefreshToken: false } }).storage;
try {
  const created = await storage.createBucket(bucket, { public: false });
  if (created.error) throw new Error('Synthetic bucket creation failed');
  const uploaded = await storage.from(bucket).upload(name, new Blob([bytes], { type: 'text/plain' }));
  if (uploaded.error) throw new Error('Synthetic file upload failed');
  const downloaded = await storage.from(bucket).download(name);
  if (downloaded.error || !downloaded.data || !Buffer.from(await downloaded.data.arrayBuffer()).equals(bytes)) throw new Error('Restored file differs from USB fixture');
  console.log('PASS: synthetic Storage fixture restored to reserved project and downloaded bytes match');
} catch (error) {
  console.error(`FAIL: ${error.message}; preserve target for investigation`);
  process.exitCode = 1;
}
