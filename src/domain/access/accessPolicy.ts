/**
 * Provider-neutral access decisions for PrintLab Suite.
 *
 * The browser and Supabase adapters supply evidence; this module owns only the
 * approved decisions from D-010 through D-027. It intentionally cannot decide
 * whether a real workstation or network is trusted.
 */

export type DeviceClass = "company-windows" | "personal-computer" | "phone";
export type NetworkLocation = "onsite" | "remote" | "unknown";
export type WorkstationEligibility = "eligible" | "ineligible" | "unknown";
export type AssuranceLevel = "aal1" | "aal2";

export interface WorkstationEvidence {
  readonly deviceClass: DeviceClass;
  readonly networkLocation: NetworkLocation;
}

export interface WorkstationEligibilityProvider {
  evaluate(evidence: WorkstationEvidence): Promise<WorkstationEligibility>;
}

export interface NamedAccessContext {
  readonly assuranceLevel: AssuranceLevel;
  readonly isSessionActive: boolean;
  readonly permissionCodes: readonly string[];
}

export type OrdinaryAccessDecision =
  | { readonly allowed: true; readonly principal: "named-user" | "shared-workstation" }
  | { readonly allowed: false; readonly reason: "named-sign-in-required" | "session-revoked" | "mfa-required" };

export function requiresNamedSignIn(
  evidence: WorkstationEvidence,
  eligibility: WorkstationEligibility,
): boolean {
  if (evidence.deviceClass !== "company-windows") return true;
  if (evidence.networkLocation !== "onsite") return true;
  return eligibility !== "eligible";
}

export function decideOrdinaryAccess(
  evidence: WorkstationEvidence,
  eligibility: WorkstationEligibility,
  namedAccess: NamedAccessContext | null,
): OrdinaryAccessDecision {
  if (namedAccess) {
    if (!namedAccess.isSessionActive) {
      return { allowed: false, reason: "session-revoked" };
    }
    if (evidence.networkLocation === "remote" && namedAccess.assuranceLevel !== "aal2") {
      return { allowed: false, reason: "mfa-required" };
    }
    return { allowed: true, principal: "named-user" };
  }

  if (requiresNamedSignIn(evidence, eligibility)) {
    return { allowed: false, reason: "named-sign-in-required" };
  }
  return { allowed: true, principal: "shared-workstation" };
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
