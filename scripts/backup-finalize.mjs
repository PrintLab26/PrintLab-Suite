import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createManifest, verifyManifest } from './backup-manifest.mjs';
import { expiryCandidates, retentionSlot } from './backup-retention.mjs';

// Set layout: <id>/files and <id>/manifest.json. Only recognized complete
// sets are inventoried. Unknown or invalid content stops retention entirely.
export async function inspectSets(sets) {
  const inventory = [];
  for (const entry of await readdir(sets, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^[a-zA-Z0-9-]+$/.test(entry.name)) throw new Error('Unrecognized backup inventory');
    const root = join(sets, entry.name);
    const record = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'));
    if (record?.manifest?.identifier !== entry.name) throw new Error('Backup identifier mismatch');
    await verifyManifest(join(root, 'files'), record.manifest);
    inventory.push({ id: entry.name, month: record.month, slot: record.slot });
  }
  return inventory;
}

export async function finalizeBackup(sets, staging, id, date) {
  if (!/^[a-zA-Z0-9-]+$/.test(id)) throw new Error('Invalid set identifier');
  const old = await inspectSets(sets);
  const expired = expiryCandidates(old, date);
  const manifest = await createManifest(join(staging, 'files'), id);
  const { month, slot } = retentionSlot(date);
  await writeFile(join(staging, 'manifest.json'), JSON.stringify({ month, slot, manifest }), { flag: 'wx' });
  await verifyManifest(join(staging, 'files'), manifest);
  const destination = join(sets, id);
  await rename(staging, destination);
  const stored = JSON.parse(await readFile(join(destination, 'manifest.json'), 'utf8'));
  if (JSON.stringify(stored) !== JSON.stringify({ month, slot, manifest })) throw new Error('Stored backup manifest verification failed');
  await verifyManifest(join(destination, 'files'), stored.manifest);
  // The new backup is verified before any prior set is removed. Cleanup failure
  // is reported separately so the successful set is not called a failed run.
  const cleanupFailures = [];
  for (const previous of expired) {
    try { await rm(join(sets, previous), { recursive: true, force: false }); }
    catch { cleanupFailures.push(previous); break; }
  }
  return { id, cleanupFailures };
}

export async function prepareSetDirectories(base) {
  await mkdir(join(base, 'sets'), { recursive: true });
  await mkdir(join(base, 'staging'), { recursive: true });
}
