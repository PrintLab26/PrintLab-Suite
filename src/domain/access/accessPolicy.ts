/**
 * Provider-neutral access decisions for PrintLab Suite.
 *
 * Named sessions are required for ordinary operations at every location.
 */

export type AssuranceLevel = "aal1" | "aal2";

export interface NamedAccessContext {
  readonly assuranceLevel: AssuranceLevel;
  readonly isSessionActive: boolean;
  readonly permissionCodes: readonly string[];
}

export type OrdinaryAccessDecision =
  | { readonly allowed: true; readonly principal: "named-user" }
  | { readonly allowed: false; readonly reason: "named-sign-in-required" | "session-revoked" | "mfa-required" };

export function requiresNamedSignIn(): boolean {
  return true;
}

export function decideOrdinaryAccess(
  namedAccess: NamedAccessContext | null,
): OrdinaryAccessDecision {
  if (namedAccess) {
    if (!namedAccess.isSessionActive) {
      return { allowed: false, reason: "session-revoked" };
    }
    return { allowed: true, principal: "named-user" };
  }

  return { allowed: false, reason: "named-sign-in-required" };
}

export function canUseProtectedPermission(
  permissionCode: string,
  namedAccess: NamedAccessContext | null,
): boolean {
  return Boolean(
    namedAccess?.isSessionActive
      && namedAccess.assuranceLevel === "aal2"
      && namedAccess.permissionCodes.includes(permissionCode),
  );
}
