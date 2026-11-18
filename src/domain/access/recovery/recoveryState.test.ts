import { describe, expect, it } from "vitest";
import {
  canTransitionRecovery,
  effectiveRecoveryState,
  isRecoveryUnfinished,
  recoveryPurposeAllowed,
  recoveryStates,
} from "./recoveryState";

describe("provider-neutral recovery state", () => {
  it("treats only active recovery states as unfinished", () => {
    expect(recoveryStates.filter(isRecoveryUnfinished)).toEqual([
      "pending",
      "recovery_only",
      "provider_cleanup_required",
    ]);
  });

  it("allows only approved forward recovery transitions", () => {
    expect(canTransitionRecovery("pending", "recovery_only")).toBe(true);
    expect(canTransitionRecovery("provider_cleanup_required", "recovery_only")).toBe(true);
    expect(canTransitionRecovery("recovery_only", "completed")).toBe(true);
    expect(canTransitionRecovery("completed", "recovery_only")).toBe(false);
    expect(canTransitionRecovery("superseded", "pending")).toBe(false);
  });

  it("expires unfinished state at the boundary but never rewrites terminal state", () => {
    const now = new Date("2026-11-18T12:00:00Z");
    expect(effectiveRecoveryState("pending", now, now)).toBe("expired");
    expect(effectiveRecoveryState("recovery_only", new Date(now.getTime() + 1), now)).toBe("recovery_only");
    expect(effectiveRecoveryState("completed", new Date(now.getTime() - 1), now)).toBe("completed");
  });

  it("limits ordinary reset and MFA cases to their required purposes", () => {
    expect(recoveryPurposeAllowed("password_reset", "replace_password")).toBe(true);
    expect(recoveryPurposeAllowed("password_reset", "replace_totp")).toBe(false);
    expect(recoveryPurposeAllowed("mfa_recovery", "replace_totp")).toBe(true);
    expect(recoveryPurposeAllowed("owner_break_glass", "confirm_replacement_pack")).toBe(true);
  });
});
