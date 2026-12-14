import test from 'node:test';
import assert from 'node:assert/strict';
import { runBackup } from './backup-runner.mjs';

test('rejects an invalid destination before accessing the drive or credentials', async () => {
  await assert.rejects(runBackup({ driveLetter: '../C', volumeId: 'synthetic', label: 'synthetic', projectRef: 'synthetic' }), /Invalid backup configuration/);
});
