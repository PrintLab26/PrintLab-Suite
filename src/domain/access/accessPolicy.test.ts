import { describe, expect, it } from "vitest";
import {
  canUseProtectedPermission,
  decideOrdinaryAccess,
  requiresNamedSignIn,
} from "./accessPolicy";

describe("approved access policy", () => {
  it("allows unsigned ordinary work only on an eligible onsite company Windows PC", () => {
    const evidence = { deviceClass: "company-windows", networkLocation: "onsite" } as const;
    expect(requiresNamedSignIn(evidence, "eligible")).toBe(false);
    expect(decideOrdinaryAccess(evidence, "eligible", null)).toEqual({
      allowed: true,
      principal: "shared-workstation",
    });
  });

  it.each([
    [{ deviceClass: "personal-computer", networkLocation: "onsite" }, "ineligible"],
    [{ deviceClass: "phone", networkLocation: "onsite" }, "ineligible"],
    [{ deviceClass: "company-windows", networkLocation: "remote" }, "ineligible"],
    [{ deviceClass: "company-windows", networkLocation: "unknown" }, "unknown"],
  ] as const)("requires named sign-in for non-shared context %#", (evidence, eligibility) => {
    expect(decideOrdinaryAccess(evidence, eligibility, null)).toEqual({
      allowed: false,
      reason: "named-sign-in-required",
    });
  });

  it("requires AAL2 for a remote named session", () => {
    expect(
      decideOrdinaryAccess(
        { deviceClass: "phone", networkLocation: "remote" },
        "ineligible",
        { assuranceLevel: "aal1", isSessionActive: true, permissionCodes: [] },
      ),
    ).toEqual({ allowed: false, reason: "mfa-required" });
  });

  it("denies a revoked named session", () => {
    expect(
      decideOrdinaryAccess(
        { deviceClass: "personal-computer", networkLocation: "onsite" },
        "ineligible",
        { assuranceLevel: "aal2", isSessionActive: false, permissionCodes: [] },
      ),
    ).toEqual({ allowed: false, reason: "session-revoked" });
  });

  it("requires an active AAL2 session and the exact protected permission", () => {
    const access = {
      assuranceLevel: "aal2",
      isSessionActive: true,
      permissionCodes: ["users.manage"],
    } as const;
    expect(canUseProtectedPermission("users.manage", access)).toBe(true);
    expect(canUseProtectedPermission("audit.view", access)).toBe(false);
    expect(canUseProtectedPermission("users.manage", { ...access, assuranceLevel: "aal1" })).toBe(false);
  });
});
