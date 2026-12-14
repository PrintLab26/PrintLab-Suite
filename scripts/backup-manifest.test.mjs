import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createManifest, verifyManifest } from './backup-manifest.mjs';

test('a complete set verifies and changed or missing files fail', async () => {
  const root = await mkdtemp(join(tmpdir(), 'printlab-backup-test-'));
  try {
    await mkdir(join(root, 'storage'));
    for (const name of ['roles.sql', 'schema.sql', 'data.sql']) await writeFile(join(root, name), 'synthetic');
    await writeFile(join(root, 'storage', 'index.json'), '[]');
    await writeFile(join(root, 'permissions.json'), '{"version":1}');
    await writeFile(join(root, 'storage', 'zero-byte-object'), '');
    const manifest = await createManifest(root, 'synthetic');
    assert.equal(await verifyManifest(root, manifest), true);
    await writeFile(join(root, 'permissions.json'), 'tampered');
    await assert.rejects(verifyManifest(root, manifest));
    await rm(join(root, 'permissions.json'));
    await assert.rejects(createManifest(root, 'synthetic'));
    const legacy = await createManifest(root, 'synthetic', 1);
    assert.equal(await verifyManifest(root, legacy), true);
    await writeFile(join(root, 'permissions.json'), '{"version":1}');
    await writeFile(join(root, 'data.sql'), 'tampered');
    await assert.rejects(verifyManifest(root, manifest));
    await rm(join(root, 'roles.sql'));
    await assert.rejects(createManifest(root, 'synthetic'));
  } finally { await rm(root, { recursive: true, force: true }); }
});
