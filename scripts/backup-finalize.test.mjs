import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { finalizeBackup, prepareSetDirectories } from './backup-finalize.mjs';

async function stage(base, name, complete = true) {
  const root = join(base, 'staging', name);
  await mkdir(join(root, 'files', 'storage'), { recursive: true });
  for (const file of ['roles.sql', 'schema.sql', ...(complete ? ['data.sql'] : [])]) await writeFile(join(root, 'files', file), 'synthetic');
  await writeFile(join(root, 'files', 'storage', 'index.json'), '[]');
  await writeFile(join(root, 'files', 'permissions.json'), '{"version":1}');
  return root;
}

test('a failed replacement preserves the previous set; a verified replacement removes it', async () => {
  const base = await mkdtemp(join(tmpdir(), 'printlab-finalize-test-'));
  try {
    await prepareSetDirectories(base);
    const sets = join(base, 'sets');
    const day = new Date(2026, 11, 29);
    await finalizeBackup(sets, await stage(base, 'first'), 'first', day);
    await assert.rejects(finalizeBackup(sets, await stage(base, 'failed', false), 'failed', day));
    assert.deepEqual(await readdir(sets), ['first']);
    await finalizeBackup(sets, await stage(base, 'second'), 'second', day);
    assert.deepEqual(await readdir(sets), ['second']);
  } finally { await rm(base, { recursive: true, force: true }); }
});
