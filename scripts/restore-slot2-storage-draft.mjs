// Owner-authorized isolated fake-data fixture restore; no cleanup.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { verifyManifest } from './backup-manifest.mjs';

// Draft remains disabled until the exact restore is separately approved.
const target = 'odrbsxryocpyuolrrejs';
const restoreApproved = false;
if (!restoreApproved) throw new Error('Slot-2 restore has not been approved.');
const id = 'backup-bda7a217-7a0c-4f8a-9e3b-b4359bcd7027';
const config = JSON.parse(await readFile(join(process.env.TEMP, 'printlab-dev-backup-b1c55eb8503941f9a573d33f3fd4ad4b.json'), 'utf8'));
if (config.projectRef !== 'wfthuzatvwvcfyszyogu' || config.driveLetter !== 'D' || config.label !== 'PRINTLAB') throw new Error('Fake Development USB configuration mismatch');
execFileSync('powershell.exe', ['-NoProfile', '-File', 'scripts/check-backup-drive.ps1', '-DriveLetter', 'D', '-ExpectedVolumeId', config.volumeId, '-ExpectedLabel', config.label], { stdio: 'ignore' });
const fixture = '2753435f-9b32-4a56-a51c-54486f4c26fa';
const bucket = `test-backup-${fixture}`;
const name = 'synthetic-only/recovery-check.txt';
const root = join('D:\\PrintLabSuiteBackups\\sets', id);
const files = join(root, 'files');
const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8')).manifest;
if (manifest?.identifier !== id || manifest.version !== 2) throw new Error('Unexpected backup manifest');
await verifyManifest(files, manifest);
const index = JSON.parse(await readFile(join(files, 'storage', 'index.json'), 'utf8'));
const item = index.objects.find(entry => entry.bucket === bucket && entry.name === name);
if (!item || index.objects.length !== 1 || !/^object-[0-9]{10}$/.test(item.file)) throw new Error('Unexpected synthetic Storage inventory');
const bytes = await readFile(join(files, 'storage', item.file));
if (bytes.toString('utf8') !== `PRINTLAB SYNTHETIC STORAGE RECOVERY TEST ${fixture}\n`) throw new Error('Synthetic fixture verification failed');
const keys = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'projects', 'api-keys', `--remote=${target}`, '--reveal', '--output', 'json'], { encoding: 'utf8', env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }));
const key = keys.find(entry => entry.name === 'service_role')?.api_key;
if (!key) throw new Error('Test project Storage credential unavailable');
const storage = createClient(`https://${target}.supabase.co`, key, { auth: { persistSession: false, autoRefreshToken: false } }).storage;
try {
  const before = await storage.from(bucket).download(name);
  if (!before.error || ![404, '404', 'not_found', 'NoSuchKey'].includes(before.error.statusCode ?? before.error.status ?? before.error.error)) throw new Error('Existing file state was not safely confirmed');
  const uploaded = await storage.from(bucket).upload(name, new Blob([bytes], { type: 'text/plain' }), { upsert: true, contentType: 'text/plain' });
  if (uploaded.error) throw new Error('Synthetic file restore failed');
  const downloaded = await storage.from(bucket).download(name);
  if (downloaded.error || !downloaded.data || !Buffer.from(await downloaded.data.arrayBuffer()).equals(bytes)) throw new Error('Restored file differs from USB backup');
  console.log('PASS: synthetic Storage bytes restored from the same backup and matched');
} catch (error) {
  console.error(`FAIL: ${error.message}; preserve target for investigation`);
  process.exitCode = 1;
}
