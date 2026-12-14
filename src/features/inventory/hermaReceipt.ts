/** Pure preparation checks. The server must independently enforce every rule. */
export type HermaReceiptRow = { metresPerRoll: number; count: number; orderedCount: number };
export type HermaReceiptSummary = {
  totalRolls: number;
  totalMetres: number;
  orderedRolls: number;
  extraRolls: number;
  lengthVariance: boolean;
};

export function isHermaEan13(value: string): boolean {
  if (!/^\d{13}$/.test(value)) return false;
  const sum = Array.from(value.slice(0, 12), (digit, index) => Number(digit) * (index % 2 === 0 ? 1 : 3))
    .reduce((a, b) => a + b, 0);
  return (10 - sum % 10) % 10 === Number(value[12]);
}

export type HermaWidthProduct = { productId: string; widthMm: number; active: boolean };
export type HermaMapping = { barcode: string; active: boolean; defaultProductId: string; version?: number; products: HermaWidthProduct[] };
export type HermaLookup =
  | { status: "found"; product: HermaWidthProduct }
  | { status: "invalid" | "unavailable" | "ambiguous" | "missing-width" };

/** Fail closed: never choose arbitrarily from duplicate or inactive mappings. */
export function resolveHermaProduct(
  barcode: string, mappings: HermaMapping[], selection: { kind: "standard" } | { kind: "other"; widthMm: number },
): HermaLookup {
  if (!isHermaEan13(barcode)) return { status: "invalid" };
  const matching = mappings.filter(mapping => mapping.barcode === barcode && mapping.active);
  if (matching.length === 0) return { status: "unavailable" };
  if (matching.length !== 1) return { status: "ambiguous" };
  const mapping = matching[0];
  if (!mapping) return { status: "unavailable" };
  if (selection.kind === "other" && (!Number.isSafeInteger(selection.widthMm) || selection.widthMm <= 0)) {
    return { status: "invalid" };
  }
  const products = mapping.products.filter(product => product.active && (selection.kind === "standard"
    ? product.productId === mapping.defaultProductId
    : product.widthMm === selection.widthMm));
  if (products.length > 1) return { status: "ambiguous" };
  const product = products[0];
  if (!product) return { status: selection.kind === "other" ? "missing-width" : "unavailable" };
  return { status: "found", product };
}

/** Device time is advisory only; server-side review must independently verify freshness. */
export function hermaCacheNeedsReview(preparedAt: string, now: number): boolean {
  const timestamp = Date.parse(preparedAt);
  return !Number.isFinite(timestamp) || !Number.isFinite(now) || timestamp > now || now - timestamp > 7 * 24 * 60 * 60 * 1000;
}

/** Review allocation of an over-delivery against the current remaining order. */
export function summarizeHermaOverDelivery(
  rows: HermaReceiptRow[], remaining: number, orderedMetresPerRoll: number,
): HermaReceiptSummary | null {
  const positiveInteger = (value: number) => Number.isSafeInteger(value) && value > 0;
  if (!positiveInteger(remaining) || !positiveInteger(orderedMetresPerRoll) || rows.length === 0) return null;
  let totalRolls = 0;
  let totalMetres = 0;
  let orderedRolls = 0;
  let lengthVariance = false;
  for (const row of rows) {
    if (!positiveInteger(row.metresPerRoll) || !positiveInteger(row.count)
      || !Number.isSafeInteger(row.orderedCount) || row.orderedCount < 0 || row.orderedCount > row.count) return null;
    totalRolls += row.count;
    totalMetres += row.count * row.metresPerRoll;
    orderedRolls += row.orderedCount;
    if (row.metresPerRoll !== orderedMetresPerRoll) lengthVariance = true;
    if (!Number.isSafeInteger(totalRolls) || !Number.isSafeInteger(totalMetres) || !Number.isSafeInteger(orderedRolls)) return null;
  }
  if (totalRolls <= remaining || orderedRolls !== remaining) return null;
  return { totalRolls, totalMetres, orderedRolls, extraRolls: totalRolls - orderedRolls, lengthVariance };
}
