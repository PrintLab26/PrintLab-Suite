import { describe, expect, it } from "vitest";
import { reconcileImportCount } from "./importReconciliation";

describe("import physical reconciliation", () => {
  it("reports matching and differing whole-item counts without altering the source", () => {
    expect(reconcileImportCount("12", "9")).toEqual({source:12, physical:9, difference:-3});
    expect(reconcileImportCount("0", "3")).toEqual({source:0, physical:3, difference:3});
    expect(reconcileImportCount("3", "3")).toEqual({source:3, physical:3, difference:0});
  });
  it("rejects blank, fractional, negative and out-of-range quantities", () => {
    for (const value of ["", "-1", "1.5", "2147483648", "NaN"]) {
      expect(reconcileImportCount("1", value)).toBeNull();
      expect(reconcileImportCount(value, "1")).toBeNull();
    }
  });
});
