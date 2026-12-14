// Calendar days 1–7, 8–14, 15–21 and 22–end form the four slots.
export function retentionSlot(date) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) throw new Error('Invalid backup date');
  const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  return { month, slot: Math.min(4, Math.ceil(date.getDate() / 7)) };
}

// Compute candidates only. The caller must verify the new set and inventory
// and safely delete these candidates only after those checks succeed.
export function expiryCandidates(inventory, date) {
  const current = retentionSlot(date);
  const first = new Date(date.getFullYear(), date.getMonth() - 5, 1);
  const cutoff = retentionSlot(first).month;
  const names = new Set();
  const slots = new Set();
  const expired = [];
  for (const item of inventory) {
    if (!item || !/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(item.month) || !Number.isInteger(item.slot) || item.slot < 1 || item.slot > 4 || typeof item.id !== 'string' || !/^[a-zA-Z0-9-]+$/.test(item.id) || item.month > current.month) throw new Error('Invalid backup inventory');
    const key = `${item.month}-${item.slot}`;
    if (names.has(item.id) || slots.has(key)) throw new Error('Duplicate backup inventory entry');
    names.add(item.id); slots.add(key);
    if (item.month < cutoff || (item.month === current.month && item.slot === current.slot)) expired.push(item.id);
  }
  return expired;
}
