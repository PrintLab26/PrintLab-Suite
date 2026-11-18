/** Provider-neutral recovery decisions approved in D-129 through D-135. */

export const recoveryKinds = [
  "password_reset",
  "mfa_recovery",
  "owner_break_glass",
  "provider_admin_recovery",
] as const;

export type RecoveryKind = (typeof recoveryKinds)[number];

export const recoveryStates = [
  "pending",
  "recovery_only",
  "provider_cleanup_required",
  "completed",
  "expired",
  "superseded",
  "failed",
] as const;

export type RecoveryState = (typeof recoveryStates)[number];
export type RecoveryPurpose = "replace_password" | "replace_totp" | "confirm_replacement_pack";

export const unfinishedRecoveryStates: readonly RecoveryState[] = [
  "pending",
  "recovery_only",
  "provider_cleanup_required",
];

const allowedTransitions: Readonly<Record<RecoveryState, readonly RecoveryState[]>> = {
  pending: ["recovery_only", "provider_cleanup_required", "completed", "expired", "superseded", "failed"],
  recovery_only: ["provider_cleanup_required", "completed", "expired", "superseded", "failed"],
  provider_cleanup_required: ["recovery_only", "failed"],
  completed: [],
  expired: [],
  superseded: [],
  failed: [],
};

export function isRecoveryUnfinished(state: RecoveryState): boolean {
  return unfinishedRecoveryStates.includes(state);
}

export function canTransitionRecovery(current: RecoveryState, next: RecoveryState): boolean {
  return allowedTransitions[current].includes(next);
}

export function effectiveRecoveryState(
  state: RecoveryState,
  expiresAt: Date,
  now: Date,
): RecoveryState {
  return isRecoveryUnfinished(state) && expiresAt.getTime() <= now.getTime() ? "expired" : state;
}

export function recoveryPurposeAllowed(kind: RecoveryKind, purpose: RecoveryPurpose): boolean {
  if (kind === "password_reset") return purpose === "replace_password";
  if (kind === "mfa_recovery") return purpose === "replace_totp";
  return true;
}
