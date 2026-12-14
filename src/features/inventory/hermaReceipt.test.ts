import { describe, expect, it } from "vitest";
import { hermaCacheNeedsReview, isHermaEan13, resolveHermaProduct, summarizeHermaOverDelivery, type HermaMapping } from "./hermaReceipt";

describe("HERMA product barcode", () => {
  it("preserves and validates a synthetic EAN-13 including its leading zero", () => {
    expect(isHermaEan13("0000000000000")).toBe(true);
    expect(isHermaEan13("0000000000001")).toBe(false);
    expect(isHermaEan13("000000000000")).toBe(false);
    expect(isHermaEan13("000000000000x")).toBe(false);
  });
});

describe("HERMA mapping and prepared cache", () => {
  const barcode = "0000000000000";
  const mapping: HermaMapping = { barcode, active: true, defaultProductId: "standard", products: [
    { productId: "standard", widthMm: 330, active: true },
    { productId: "other", widthMm: 333, active: true },
    { productId: "retired", widthMm: 335, active: false },
  ] };
  it("uses the saved default or an exact active width", () => {
    expect(resolveHermaProduct(barcode, [mapping], { kind: "standard" })).toMatchObject({ status: "found", product: { productId: "standard" } });
    expect(resolveHermaProduct(barcode, [mapping], { kind: "other", widthMm: 333 })).toMatchObject({ status: "found", product: { productId: "other" } });
    expect(resolveHermaProduct(barcode, [mapping], { kind: "other", widthMm: 335 })).toEqual({ status: "missing-width" });
  });
  it("does not guess for invalid, inactive or ambiguous records", () => {
    expect(resolveHermaProduct("0000000000001", [mapping], { kind: "standard" })).toEqual({ status: "invalid" });
    expect(resolveHermaProduct(barcode, [{ ...mapping, active: false }], { kind: "standard" })).toEqual({ status: "unavailable" });
    expect(resolveHermaProduct(barcode, [mapping, mapping], { kind: "standard" })).toEqual({ status: "ambiguous" });
    expect(resolveHermaProduct(barcode, [{ ...mapping, products: [...mapping.products, { productId: "duplicate", widthMm: 333, active: true }] }], { kind: "other", widthMm: 333 })).toEqual({ status: "ambiguous" });
  });
  it("warns after seven days and for untrustworthy times", () => {
    const now = Date.parse("2026-12-10T12:00:00Z");
    expect(hermaCacheNeedsReview("2026-12-03T12:00:00Z", now)).toBe(false);
    expect(hermaCacheNeedsReview("2026-12-03T11:59:59Z", now)).toBe(true);
    expect(hermaCacheNeedsReview("2026-12-11T12:00:00Z", now)).toBe(true);
    expect(hermaCacheNeedsReview("invalid", now)).toBe(true);
  });
});

describe("HERMA over-delivery review", () => {
  const rows: [{ metresPerRoll: number; count: number; orderedCount: number }, { metresPerRoll: number; count: number; orderedCount: number }] = [
    { metresPerRoll: 4000, count: 2, orderedCount: 1 },
    { metresPerRoll: 3500, count: 2, orderedCount: 1 },
  ];
  it("summarizes the explicit mixed-length allocation", () => {
    expect(summarizeHermaOverDelivery(rows, 2, 4000)).toEqual({
      totalRolls: 4, totalMetres: 15000, orderedRolls: 2, extraRolls: 2, lengthVariance: true,
    });
  });
  it("rejects incomplete or impossible allocations and non-whole quantities", () => {
    expect(summarizeHermaOverDelivery([{ ...rows[0], orderedCount: 0 }, rows[1]], 2, 4000)).toBeNull();
    expect(summarizeHermaOverDelivery([{ ...rows[0], orderedCount: 3 }, rows[1]], 2, 4000)).toBeNull();
    expect(summarizeHermaOverDelivery([{ ...rows[0], count: 1.5 }, rows[1]], 2, 4000)).toBeNull();
    expect(summarizeHermaOverDelivery(rows, 4, 4000)).toBeNull();
  });
  it("rejects unsafe numerical totals", () => {
    expect(summarizeHermaOverDelivery([{ metresPerRoll: Number.MAX_SAFE_INTEGER, count: 2, orderedCount: 1 }], 1, 4000)).toBeNull();
  });
});
