import test from 'node:test';
import assert from 'node:assert/strict';
import { expiryCandidates, retentionSlot } from './backup-retention.mjs';

test('fourth slot covers the fifth week', () => {
  for (const day of [22, 28, 29, 30, 31]) assert.equal(retentionSlot(new Date(2026, 11, day)).slot, 4);
  assert.equal(retentionSlot(new Date(2026, 11, 21)).slot, 3);
});

test('replacement and expiry keep the other five months and weekly slots', () => {
  const old = [{ id: 'old', month: '2026-06', slot: 2 }, { id: 'keep', month: '2026-07', slot: 1 }, { id: 'prior', month: '2026-12', slot: 3 }, { id: 'replace', month: '2026-12', slot: 4 }];
  assert.deepEqual(expiryCandidates(old, new Date(2026, 11, 30)), ['old', 'replace']);
  assert.throws(() => expiryCandidates([...old, { id: 'duplicate', month: '2026-12', slot: 4 }], new Date(2026, 11, 30)));
});
