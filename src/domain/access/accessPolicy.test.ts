import { describe, expect, it } from "vitest";
import {
  canUseProtectedPermission,
  decideOrdinaryAccess,
  requiresNamedSignIn,
} from "./accessPolicy";

describe("approved access policy", () => {
  it("requires sign-in even on an eligible onsite company Windows PC", () => {
    expect(requiresNamedSignIn()).toBe(true);
    expect(decideOrdinaryAccess(null)).toEqual({
      allowed: false,
      reason: "named-sign-in-required",
    });
  });

  it("allows ordinary work for an AAL1 named session", () => {
    expect(
      decideOrdinaryAccess(
        { assuranceLevel: "aal1", isSessionActive: true, permissionCodes: [] },
      ),
    ).toEqual({ allowed: true, principal: "named-user" });
  });

  it("denies a revoked named session", () => {
    expect(
      decideOrdinaryAccess(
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
