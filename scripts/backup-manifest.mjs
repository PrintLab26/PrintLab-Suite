import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';

// The manifest is verified against the files on the destination, not the source.
export async function hashFile(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

async function filesUnder(root, directory = root) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Links are not accepted in backup sets');
    if (entry.isDirectory()) files.push(...await filesUnder(root, path));
    else if (entry.isFile()) files.push(relative(root, path).split(sep).join('/'));
    else throw new Error('Unexpected item in backup set');
  }
  return files.sort();
}

export async function createManifest(root, identifier, version = 2) {
  const files = await filesUnder(root);
  if (![1, 2].includes(version)) throw new Error('Unsupported backup manifest version');
  const required = ['roles.sql', 'schema.sql', 'data.sql', 'storage/index.json', ...(version === 2 ? ['permissions.json'] : [])];
  if (!required.every(f => files.includes(f))) {
    throw new Error('The backup set is incomplete');
  }
  const entries = [];
  for (const name of files) {
    const path = join(root, ...name.split('/'));
    const stat = await lstat(path);
    if (!stat.isFile() || (required.includes(name) && stat.size === 0)) throw new Error('A required backup file is empty');
    entries.push({ name, size: stat.size, sha256: await hashFile(path) });
  }
  return { version, identifier, files: entries };
}

export async function verifyManifest(root, manifest) {
  if (![1, 2].includes(manifest?.version) || typeof manifest.identifier !== 'string' || !Array.isArray(manifest.files)) throw new Error('Invalid manifest');
  const actual = await createManifest(root, manifest.identifier, manifest.version);
  if (JSON.stringify(actual) !== JSON.stringify(manifest)) throw new Error('Backup set verification failed');
  return true;
}

export async function readManifest(path) {
  return JSON.parse(await readFile(resolve(path), 'utf8'));
}
