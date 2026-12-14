import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportStorage } from './backup-storage.mjs';

test('exports nested objects and preserves names without using them as local paths', async () => {
  const root = await mkdtemp(join(tmpdir(), 'printlab-storage-test-'));
  try {
    const storage = {
      listBuckets: async () => ({ data: [{ id: 'synthetic' }] }),
      from: () => ({
        list: async prefix => ({ data: prefix ? [{ name: 'file.txt', id: '1', metadata: {} }] : [{ name: 'folder', id: null }] }),
        download: async name => ({ data: new Blob([name]) }),
      }),
    };
    const destination = join(root, 'storage');
    assert.equal(await exportStorage(storage, destination), 1);
    const index = JSON.parse(await readFile(join(destination, 'index.json'), 'utf8'));
    assert.equal(index.objects[0].name, 'folder/file.txt');
    assert.equal(await readFile(join(destination, index.objects[0].file), 'utf8'), 'folder/file.txt');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('storage enumeration failures fail the export', async () => {
  const root = await mkdtemp(join(tmpdir(), 'printlab-storage-test-'));
  try {
    await assert.rejects(exportStorage({ listBuckets: async () => ({ error: new Error('denied') }) }, join(root, 'storage')));
  } finally { await rm(root, { recursive: true, force: true }); }
});
