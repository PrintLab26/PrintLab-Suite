// D-072: the reviewed physical count, rather than the source quantity, is the opening quantity.
export function reconcileImportCount(source: string, physical: string): { source: number; physical: number; difference: number } | null {
  const parse = (value: string): number | null => {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const amount = Number(trimmed);
    return Number.isSafeInteger(amount) && amount <= 2147483647 ? amount : null;
  };
  const sourceCount = parse(source);
  const physicalCount = parse(physical);
  if (sourceCount === null || physicalCount === null) return null;
  return { source: sourceCount, physical: physicalCount, difference: physicalCount - sourceCount };
}
