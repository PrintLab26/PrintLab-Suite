// Creates only labelled synthetic Development data and an additional USB fixture.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { exportStorage } from './backup-storage.mjs';

const ref = 'wfthuzatvwvcfyszyogu';
const config = JSON.parse(await readFile(join(process.env.TEMP, 'printlab-dev-backup-b1c55eb8503941f9a573d33f3fd4ad4b.json'), 'utf8'));
if (config.projectRef !== ref || config.driveLetter !== 'D' || config.label !== 'PRINTLAB') throw new Error('Development USB configuration mismatch');
execFileSync('powershell.exe', ['-NoProfile', '-File', 'scripts/check-backup-drive.ps1', '-DriveLetter', config.driveLetter, '-ExpectedVolumeId', config.volumeId, '-ExpectedLabel', config.label], { stdio: 'ignore' });
const keys = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'projects', 'api-keys', `--remote=${ref}`, '--reveal', '--output', 'json'], { encoding: 'utf8', env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }));
const key = keys.find(item => item.name === 'service_role')?.api_key;
if (!key) throw new Error('Development Storage credential unavailable');
const storage = createClient(`https://${ref}.supabase.co`, key, { auth: { persistSession: false, autoRefreshToken: false } }).storage;
const id = randomUUID();
const bucket = `test-backup-${id}`;
const name = 'synthetic-only/recovery-check.txt';
const contents = `PRINTLAB SYNTHETIC STORAGE RECOVERY TEST ${id}\n`;
const destination = join('D:\\PrintLabSuiteBackups\\staging', `storage-test-${id}`);
try {
  const created = await storage.createBucket(bucket, { public: false });
  if (created.error) throw new Error('Could not create synthetic bucket');
  const uploaded = await storage.from(bucket).upload(name, new Blob([contents], { type: 'text/plain' }));
  if (uploaded.error) throw new Error('Could not upload synthetic file');
  await exportStorage(storage, destination);
  const index = JSON.parse(await readFile(join(destination, 'index.json'), 'utf8'));
  const object = index.objects.find(item => item.bucket === bucket && item.name === name);
  if (!object || await readFile(join(destination, object.file), 'utf8') !== contents) throw new Error('Exported synthetic file did not match');
  console.log(`PASS: synthetic Storage file exported and matched; fixture ${id} retained in Development and USB staging`);
} catch (error) {
  console.error(`FAIL: ${error.message}; synthetic fixture ${id} may remain`);
  process.exitCode = 1;
}
