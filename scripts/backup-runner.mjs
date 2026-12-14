import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { exportStorage } from './backup-storage.mjs';
import { finalizeBackup, inspectSets } from './backup-finalize.mjs';
import { portableExport } from './backup-portable-export.mjs';
import { capturePermissions } from './backup-permissions.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export async function runBackup(config) {
  if (process.platform !== 'win32' || !/^[A-Za-z]$/.test(config.driveLetter) || !config.volumeId || !config.label || !/^[a-z0-9]+$/.test(config.projectRef)) throw new Error('Invalid backup configuration');
  const linked = JSON.parse(await readFile(join(root, 'supabase', '.temp', 'linked-project.json'), 'utf8'));
  if (linked.ref !== config.projectRef || process.env.PRINTLAB_BACKUP_URL !== `https://${config.projectRef}.supabase.co`) throw new Error('Database and Storage project identity do not match');
  if (!process.env.PRINTLAB_BACKUP_KEY) throw new Error('Storage backup credential is missing');
  const checkDrive = () => {
    const result = execFileSync('powershell.exe', ['-NoProfile', '-File', join(root, 'scripts', 'check-backup-drive.ps1'), '-DriveLetter', config.driveLetter, '-ExpectedVolumeId', config.volumeId, '-ExpectedLabel', config.label], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const drive = JSON.parse(result);
    if (drive.FreeBytes < 104857600) throw new Error('Insufficient free space on the designated drive');
  };
  checkDrive();
  const base = `${config.driveLetter.toUpperCase()}:\\PrintLabSuiteBackups`;
  await mkdir(base, { recursive: false }).catch(error => { if (error.code !== 'EEXIST') throw error; });
  if ((await lstat(base)).isSymbolicLink() || !(await realpath(base)).toLowerCase().startsWith(`${config.driveLetter.toLowerCase()}:\\`)) throw new Error('Backup destination is not on the designated drive');
  const sets = join(base, 'sets');
  for (const directory of [sets, join(base, 'staging')]) {
    await mkdir(directory, { recursive: false }).catch(error => { if (error.code !== 'EEXIST') throw error; });
    if ((await lstat(directory)).isSymbolicLink() || !(await realpath(directory)).toLowerCase().startsWith(`${config.driveLetter.toLowerCase()}:\\`)) throw new Error('Backup directory is not on the designated drive');
  }
  await inspectSets(sets);
  const id = `backup-${randomUUID()}`;
  const staging = join(base, 'staging', id);
  await mkdir(join(staging, 'files'), { recursive: true });
  let phase = 'database export';
  try {
    const cli = join(root, 'node_modules', 'supabase', 'dist', 'supabase.js');
    for (const [file, kind] of [['roles.sql', 'roles'], ['schema.sql', 'schema'], ['data.sql', 'data']]) {
      checkDrive();
      portableExport({ cli, projectRef: config.projectRef, kind, output: join(staging, 'files', file), pgBin: config.pgBin, gitBin: config.gitBin });
    }
    phase = 'permissions snapshot';
    checkDrive();
    await capturePermissions({ cli, projectRef: config.projectRef, pgBin: config.pgBin, output: join(staging, 'files', 'permissions.json') });
    phase = 'Storage export';
    checkDrive();
    const client = createClient(process.env.PRINTLAB_BACKUP_URL, process.env.PRINTLAB_BACKUP_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    await exportStorage(client.storage, join(staging, 'files', 'storage'));
    phase = 'verification and retention';
    checkDrive();
    const result = await finalizeBackup(sets, staging, id, new Date());
    return result;
  } catch {
    try { await writeFile(join(staging, 'FAILED.txt'), `Backup incomplete during ${phase}. Preserve this staging directory securely until the issue is resolved.\n`, { flag: 'wx' }); } catch { /* Destination may be unavailable. */ }
    throw new Error(`Backup failed during ${phase}. Earlier sets were not intentionally removed before verification. Preserve the staging directory and retry after correcting the problem.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (!process.argv[2]) throw new Error('Missing configuration path');
    const config = JSON.parse(await readFile(resolve(process.argv[2]), 'utf8'));
    const result = await runBackup(config);
    console.log(`Backup verified: ${result.id}`);
    if (result.cleanupFailures.length) console.log('Retention cleanup needs owner attention; no further cleanup was attempted.');
  } catch (error) {
    console.error(error.message || 'Backup failed.');
    process.exitCode = 1;
  }
}
