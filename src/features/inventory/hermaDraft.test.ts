import { expect, it } from "vitest";
import { createHermaCapture, createHermaNewWidthCapture, type HermaDraftInput } from "./hermaDraft";
import type { HermaOfflineSnapshot } from "./hermaOfflineStore";

const snapshot: HermaOfflineSnapshot = { userId: "user", sessionId: "session", preparationId: "prep", preparedAt: "2026-12-10T00:00:00Z", mappings: [{ barcode: "0000000000000", active: true, defaultProductId: "p", version: 3, products: [{ productId: "p", widthMm: 330, active: true }] }], products: [{ id: "p", name: "TEST ONLY", widthMm: 330, version: 2 }], orders: [{ id: "order", productId: "p", remaining: 2, length: 4000, version: 4, reference: "TEST ONLY" }] };
const example = (): HermaDraftInput => ({ draftId: "draft", capturedAt: "2026-12-10T00:00:00Z", barcode: "0000000000000", width: { kind: "standard" }, orderId: "order", varianceReason: "  TEST ONLY excess  ", rows: [{ metres: 4000, count: 2, orderedCount: 1 }, { metres: 3500, count: 2, orderedCount: 1 }] });

it("creates one complete mixed-length capture with prepared versions and trimmed review reason", () => {
  expect(createHermaCapture(snapshot, example())).toMatchObject({ preparationId: "prep", productId: "p", productVersion: 2, mappingVersion: 3, orderVersion: 4, varianceReason: "TEST ONLY excess", rows: example().rows });
});

it("rejects unsafe allocations, unknown widths and extra rolls without a reason", () => {
  expect(() => createHermaCapture(snapshot, { ...example(), rows: [{ metres: 4000, count: 4, orderedCount: 1 }] })).toThrow("HERMA_INVALID_ALLOCATION");
  expect(() => createHermaCapture(snapshot, { ...example(), varianceReason: " " })).toThrow("HERMA_REVIEW_REASON_REQUIRED");
  expect(() => createHermaCapture(snapshot, { ...example(), width: { kind: "other", widthMm: 333 } })).toThrow("HERMA_MISSING_WIDTH");
  expect(() => createHermaCapture(snapshot, { ...example(), rows: [{ metres: 4000, count: 1.5, orderedCount: 1 }] })).toThrow("HERMA_INVALID_ROWS");
});

it("keeps a new-width product proposal with the entire offline batch", () => {
  const proposal = { displayName: "TEST ONLY", supplierManufacturer: "TEST", supplierProductCode: "TEST-1", reportingGroup: "", storageLocation: "TEST", lowStockCount: 2, technicalNotes: "", materialFamily: "", appearance: "", thicknessMicrometres: null, grammageGPerM2: null, treatmentSpecification: "", coreDiameterMm: null, faceMaterialCode: "", adhesiveCode: "", linerCode: "" };
  const input = { ...example(), orderId: null, width: { kind: "other" as const, widthMm: 333 }, rows: [{ metres: 4000, count: 2, orderedCount: 0 }, { metres: 3500, count: 1, orderedCount: 0 }] };
  expect(createHermaNewWidthCapture(snapshot, input, proposal)).toMatchObject({ widthMm: 333, productId: "", mappingVersion: 3, newProduct: proposal, rows: input.rows });
  expect(() => createHermaNewWidthCapture(snapshot, { ...input, width: { kind: "other", widthMm: 330 } }, proposal)).toThrow("HERMA_WIDTH_NOT_NEW");
  expect(() => createHermaNewWidthCapture(snapshot, { ...input, orderId: "order" }, proposal)).toThrow("HERMA_INCOMPLETE_PREPARATION");
  expect(() => createHermaNewWidthCapture(snapshot, input, { ...proposal, displayName: "" })).toThrow("HERMA_INVALID_PRODUCT");
});
