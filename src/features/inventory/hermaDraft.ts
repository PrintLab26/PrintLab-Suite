import { resolveHermaProduct } from "./hermaReceipt";
import type { HermaBatchCapture, HermaNewProduct, HermaOfflineSnapshot } from "./hermaOfflineStore";

export type HermaDraftInput = {
  draftId: string; capturedAt: string; barcode: string;
  width: { kind: "standard" } | { kind: "other"; widthMm: number };
  orderId: string | null; varianceReason: string | null;
  rows: { metres: number; count: number; orderedCount: number }[];
};

/** Local review validation only. The server independently validates and authorizes. */
export function createHermaCapture(snapshot: HermaOfflineSnapshot, input: HermaDraftInput): HermaBatchCapture {
  const found = resolveHermaProduct(input.barcode, snapshot.mappings, input.width);
  if (found.status !== "found") throw new Error(`HERMA_${found.status.toUpperCase().replace("-", "_")}`);
  const mapping = snapshot.mappings.find(item => item.barcode === input.barcode && item.active);
  const product = snapshot.products?.find(item => item.id === found.product.productId);
  const order = input.orderId ? snapshot.orders?.find(item => item.id === input.orderId && item.productId === found.product.productId) : undefined;
  if (!input.draftId || !Number.isFinite(Date.parse(input.capturedAt)) || !snapshot.preparationId || !product || !Number.isSafeInteger(product.version)
    || !mapping || !Number.isSafeInteger(mapping.version) || !mapping.version || (input.orderId && !order)) throw new Error("HERMA_INCOMPLETE_PREPARATION");
  if (!input.rows.length) throw new Error("HERMA_INVALID_ROWS");
  let total = 0; let allocated = 0; let metres = 0;
  for (const row of input.rows) {
    if (!Number.isSafeInteger(row.metres) || row.metres <= 0 || !Number.isSafeInteger(row.count) || row.count <= 0
      || row.metres > 2_147_483_647 || row.count > 2_147_483_647
      || !Number.isSafeInteger(row.orderedCount) || row.orderedCount < 0 || row.orderedCount > row.count) throw new Error("HERMA_INVALID_ROWS");
    total += row.count; allocated += row.orderedCount; metres += row.metres * row.count;
    if (!Number.isSafeInteger(total) || !Number.isSafeInteger(allocated) || !Number.isSafeInteger(metres)) throw new Error("HERMA_INVALID_ROWS");
  }
  if (order ? allocated !== Math.min(total, order.remaining) : allocated !== 0) throw new Error("HERMA_INVALID_ALLOCATION");
  const reason = input.varianceReason?.trim() || null;
  if (order && total > order.remaining && !reason) throw new Error("HERMA_REVIEW_REASON_REQUIRED");
  return {
    draftId: input.draftId, preparationId: snapshot.preparationId, userId: snapshot.userId, sessionId: snapshot.sessionId, capturedAt: input.capturedAt,
    barcode: input.barcode, productId: product.id, widthMm: product.widthMm, productVersion: product.version, mappingVersion: mapping.version,
    orderId: order?.id ?? null, orderVersion: order?.version ?? null, varianceReason: reason,
    rows: input.rows.map(row => ({ metres: row.metres, count: row.count, orderedCount: row.orderedCount })),
  };
}

/** Prepare a new-width proposal. Product, mapping and stock are created only by the protected server transaction. */
export function createHermaNewWidthCapture(snapshot: HermaOfflineSnapshot, input: HermaDraftInput, product: HermaNewProduct): HermaBatchCapture {
  if (input.width.kind !== "other" || resolveHermaProduct(input.barcode, snapshot.mappings, input.width).status !== "missing-width") {
    throw new Error("HERMA_WIDTH_NOT_NEW");
  }
  const mapping = snapshot.mappings.find(item => item.barcode === input.barcode && item.active);
  if (!input.draftId || !Number.isFinite(Date.parse(input.capturedAt)) || !snapshot.preparationId || !mapping
    || !Number.isSafeInteger(mapping.version) || !mapping.version || input.orderId) throw new Error("HERMA_INCOMPLETE_PREPARATION");
  if (!product.displayName.trim() || !product.supplierManufacturer.trim() || !product.supplierProductCode.trim() || !product.storageLocation.trim()
    || !Number.isSafeInteger(product.lowStockCount) || product.lowStockCount < 0 || product.lowStockCount > 2_147_483_647
    || [product.thicknessMicrometres, product.grammageGPerM2, product.coreDiameterMm].some(value => value !== null && (!Number.isFinite(value) || value <= 0))) throw new Error("HERMA_INVALID_PRODUCT");
  if (!input.rows.length) throw new Error("HERMA_INVALID_ROWS");
  let totalMetres = 0;
  for (const row of input.rows) {
    if (!Number.isSafeInteger(row.metres) || row.metres <= 0 || row.metres > 2_147_483_647
      || !Number.isSafeInteger(row.count) || row.count <= 0 || row.count > 2_147_483_647 || row.orderedCount !== 0) throw new Error("HERMA_INVALID_ROWS");
    totalMetres += row.metres * row.count;
    if (!Number.isSafeInteger(totalMetres)) throw new Error("HERMA_INVALID_ROWS");
  }
  return {
    draftId: input.draftId, preparationId: snapshot.preparationId, userId: snapshot.userId, sessionId: snapshot.sessionId,
    capturedAt: input.capturedAt, barcode: input.barcode, productId: "", widthMm: input.width.widthMm,
    productVersion: 0, mappingVersion: mapping.version, orderId: null, orderVersion: null, varianceReason: null,
    rows: input.rows.map(row => ({ ...row })), newProduct: { ...product },
  };
}
