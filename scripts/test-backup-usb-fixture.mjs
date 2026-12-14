// Synthetic-only USB verification. Never run this against a backup-set folder.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, parse, resolve } from 'node:path';
import { finalizeBackup, prepareSetDirectories } from './backup-finalize.mjs';

const drive = process.argv[2];
if (process.platform !== 'win32' || !/^[A-Za-z]:\\$/.test(drive ?? '')) throw new Error('Provide a Windows drive root');
const root = await realpath(drive);
if (resolve(root).toLowerCase() !== resolve(drive).toLowerCase() || parse(root).root.toLowerCase() !== root.toLowerCase()) throw new Error('Unexpected drive root');
const fixture = await mkdtemp(join(root, 'PrintLab-synthetic-backup-'));
try {
  await prepareSetDirectories(fixture);
  const stage = async (name, complete) => {
    const path = join(fixture, 'staging', name);
    await mkdir(join(path, 'files', 'storage'), { recursive: true });
    for (const file of ['roles.sql', 'schema.sql', ...(complete ? ['data.sql'] : [])]) await writeFile(join(path, 'files', file), 'SYNTHETIC TEST ONLY');
    await writeFile(join(path, 'files', 'storage', 'index.json'), '[]');
    return path;
  };
  const sets = join(fixture, 'sets');
  const date = new Date(2026, 11, 29);
  await finalizeBackup(sets, await stage('first', true), 'first', date);
  await assert.rejects(finalizeBackup(sets, await stage('failed', false), 'failed', date));
  assert.deepEqual(await readdir(sets), ['first']);
  await finalizeBackup(sets, await stage('second', true), 'second', date);
  assert.deepEqual(await readdir(sets), ['second']);
  console.log('PASS: synthetic USB set verification, failed-backup preservation, and replacement.');
} finally {
  if (dirname(fixture).toLowerCase() !== root.toLowerCase() || !basename(fixture).startsWith('PrintLab-synthetic-backup-')) throw new Error('Refusing to remove unexpected path');
  await rm(fixture, { recursive: true, force: false });
}
