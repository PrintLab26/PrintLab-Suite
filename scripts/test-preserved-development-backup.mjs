// Fake Development only. Creates a separate verified test set without retention.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { portableExport } from './backup-portable-export.mjs';
import { capturePermissions } from './backup-permissions.mjs';
import { exportStorage } from './backup-storage.mjs';
import { createManifest, verifyManifest } from './backup-manifest.mjs';
import { inspectSets } from './backup-finalize.mjs';

const ref = 'wfthuzatvwvcfyszyogu';
const config = JSON.parse(await readFile(join(process.env.TEMP, 'printlab-dev-backup-b1c55eb8503941f9a573d33f3fd4ad4b.json'), 'utf8'));
if (config.projectRef !== ref || config.driveLetter !== 'D' || config.label !== 'PRINTLAB') throw new Error('Fake Development USB configuration mismatch');
const checkDrive = () => execFileSync('powershell.exe', ['-NoProfile', '-File', 'scripts/check-backup-drive.ps1', '-DriveLetter', 'D', '-ExpectedVolumeId', config.volumeId, '-ExpectedLabel', config.label], { stdio: 'ignore' });
checkDrive();
const base = 'D:\\PrintLabSuiteBackups';
const sets = join(base, 'sets');
const before = await inspectSets(sets);
const staging = join(base, 'staging');
if ((await lstat(staging)).isSymbolicLink() || !(await realpath(staging)).toLowerCase().startsWith('d:\\')) throw new Error('Invalid staging destination');
const id = `verification-${randomUUID()}`;
const dir = join(staging, id);
await mkdir(join(dir, 'files'), { recursive: true });
const files = join(dir, 'files');
const cli = join(process.cwd(), 'node_modules', 'supabase', 'dist', 'supabase.js');
let phase = 'database';
try {
  for (const [file, kind] of [['roles.sql', 'roles'], ['schema.sql', 'schema'], ['data.sql', 'data']]) {
    checkDrive();
    portableExport({ cli, projectRef: ref, kind, output: join(files, file), pgBin: config.pgBin, gitBin: config.gitBin });
  }
  phase = 'permissions';
  checkDrive();
  await capturePermissions({ cli, projectRef: ref, pgBin: config.pgBin, output: join(files, 'permissions.json') });
  phase = 'Storage';
  const keys = JSON.parse(execFileSync(process.execPath, [cli, 'projects', 'api-keys', `--remote=${ref}`, '--reveal', '--output', 'json'], { encoding: 'utf8', env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }));
  const key = keys.find(item => item.name === 'service_role')?.api_key;
  if (!key) throw new Error('Development Storage credential unavailable');
  checkDrive();
  const client = createClient(`https://${ref}.supabase.co`, key, { auth: { persistSession: false, autoRefreshToken: false } });
  await exportStorage(client.storage, join(files, 'storage'));
  phase = 'verification';
  checkDrive();
  const manifest = await createManifest(files, id);
  await writeFile(join(dir, 'manifest.json'), JSON.stringify({ manifest }), { flag: 'wx' });
  await verifyManifest(files, manifest);
  const after = await inspectSets(sets);
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Retained set inventory changed');
  const index = JSON.parse(await readFile(join(files, 'storage', 'index.json'), 'utf8'));
  const fixture = index.objects.find(item => item.bucket === 'test-backup-2753435f-9b32-4a56-a51c-54486f4c26fa' && item.name === 'synthetic-only/recovery-check.txt');
  if (!fixture || await readFile(join(files, 'storage', fixture.file), 'utf8') !== 'PRINTLAB SYNTHETIC STORAGE RECOVERY TEST 2753435f-9b32-4a56-a51c-54486f4c26fa\n') throw new Error('Synthetic Storage fixture mismatch');
  console.log(`PASS: complete synthetic verification set ${id}; Storage fixture matched; ${after.length} existing set(s) preserved`);
} catch {
  try { await writeFile(join(dir, 'FAILED.txt'), `Synthetic backup verification failed during ${phase}. Preserve this directory.\n`, { flag: 'wx' }); } catch { /* Destination may be unavailable. */ }
  console.error(`FAIL: synthetic backup verification failed during ${phase}; preserve staging and earlier sets`);
  process.exitCode = 1;
}
