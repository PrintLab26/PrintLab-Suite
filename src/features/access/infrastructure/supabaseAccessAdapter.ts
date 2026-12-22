import type { AssuranceLevel } from "../../../domain/access/accessPolicy";
import {
  getSupabaseBrowserClient,
  getSupabaseBrowserConfiguration,
  type SupabaseBrowserClient,
} from "../../../shared/api/supabaseBrowserClient";

export type NamedAccessMode = "named_onsite" | "named_remote";

export interface NamedSessionSummary {
  readonly sessionReference: string;
  readonly createdAt: string;
  readonly lastRefreshedAt: string | null;
  readonly assuranceLevel: AssuranceLevel;
  readonly isCurrent: boolean;
  readonly isRevoked: boolean;
}

/** The signed-in account as the database sees it; null when the session is not authorized. */
export interface MyAccount {
  readonly username: string;
  readonly displayName: string;
  readonly assuranceLevel: string;
  readonly sessionReference: string | null;
  readonly permissionCodes: readonly string[];
  /** True only for the designated owner (D-209); false when unknown. */
  readonly isOwner: boolean;
}

export interface ManagedUserSummary {
  readonly userReference: string;
  readonly username: string;
  readonly displayName: string;
  readonly contactEmail: string | null;
  readonly isActive: boolean;
  readonly permissionCodes: readonly string[];
  readonly activeSessionCount: number;
}

export interface ManagedSessionSummary {
  readonly sessionReference: string;
  readonly createdAt: string;
  readonly lastRefreshedAt: string | null;
  readonly assuranceLevel: AssuranceLevel;
  readonly isRevoked: boolean;
}

export interface PermissionDefinition {
  readonly code: string;
  readonly description: string;
}

export interface CreateManagedUserInput {
  readonly username: string;
  readonly displayName: string;
  readonly contactEmail: string;
  readonly password: string;
  readonly permissionCodes: readonly string[];
}

export type IdentityVerificationMethod = "in_person" | "known_phone";

export interface PasswordResetReveal {
  readonly temporaryPassword: string;
  readonly expiresAt: string;
}

export interface BreakGlassPackReveal {
  readonly packId: string;
  readonly packIdentifier: string;
  readonly recoveryKey: string;
}

export interface ManagedMfaFactor {
  readonly id: string;
  readonly friendlyName: string | null;
  readonly createdAt: string;
}

export type UsernameSignInResult =
  | { readonly recoveryRequired: false; readonly requiresMfa: boolean; readonly assuranceLevel: AssuranceLevel }
  | { readonly recoveryRequired: true; readonly recoveryKind: "password"; readonly recoveryCapability: string; readonly recoveryExpiresAt: string }
  | { readonly recoveryRequired: true; readonly recoveryKind: "mfa"; readonly recoveryCaseId: string; readonly remainingFactorRequired: boolean }
  | { readonly recoveryRequired: true; readonly recoveryKind: "owner-break-glass"; readonly recoveryCaseId: string };

export type AccessManagementErrorCode =
  | "OWNER_SELF_DEACTIVATION_DENIED"
  | "LAST_MANAGER_PROTECTED"
  | "VERIFIED_MANAGER_SUCCESSOR_REQUIRED"
  | "MANAGED_USER_NOT_FOUND"
  | "UNKNOWN_PERMISSION"
  | "INVALID_USER_DETAILS"
  | "PASSWORD_TOO_SHORT"
  | "PASSWORD_REJECTED"
  | "PASSWORD_CONFIRMATION_MISMATCH"
  | "USERNAME_UNAVAILABLE"
  | "OWNER_BREAK_GLASS_REQUIRED"
  | "MFA_RECOVERY_IN_PROGRESS"
  | "MFA_RECOVERY_STATUS_UNCERTAIN"
  | "MANAGEMENT_OPERATION_FAILED";

export class AccessManagementError extends Error {
  constructor(readonly code: AccessManagementErrorCode) {
    super(code);
    this.name = "AccessManagementError";
  }
}

interface OrdinaryLoginResponse {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly requiresMfa: boolean;
}

interface RecoveryLoginResponse {
  readonly recoveryRequired: true;
  readonly recoveryCapability: string;
  readonly recoveryExpiresAt: string;
}

interface MfaRecoveryLoginResponse {
  readonly mfaRecoveryRequired: true;
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly recoveryCaseId: string;
  readonly remainingFactorRequired: boolean;
}

interface OwnerBreakGlassLoginResponse {
  readonly ownerBreakGlassRequired: true;
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly recoveryCaseId: string;
}

interface SessionRow {
  session_reference: string;
  created_at: string;
  last_refreshed_at: string | null;
  assurance_level: AssuranceLevel;
  is_current: boolean;
  is_revoked: boolean;
}

interface ManagedUserRow {
  user_reference: string;
  username: string;
  display_name: string;
  contact_email: string | null;
  is_active: boolean;
  permission_codes: string[] | null;
  active_session_count: number | string;
}

interface ManagedSessionRow {
  session_reference: string;
  created_at: string;
  last_refreshed_at: string | null;
  assurance_level: AssuranceLevel;
  is_revoked: boolean;
}

interface PermissionDefinitionRow {
  code: string;
  description: string;
}

function mapManagementError(message: string): AccessManagementError {
  const knownErrors: Record<string, AccessManagementErrorCode> = {
    PRINTLAB_OWNER_SELF_DEACTIVATION_DENIED: "OWNER_SELF_DEACTIVATION_DENIED",
    PRINTLAB_LAST_MANAGER_PROTECTED: "LAST_MANAGER_PROTECTED",
    PRINTLAB_VERIFIED_MANAGER_SUCCESSOR_REQUIRED: "VERIFIED_MANAGER_SUCCESSOR_REQUIRED",
    PRINTLAB_MANAGED_USER_NOT_FOUND: "MANAGED_USER_NOT_FOUND",
    PRINTLAB_UNKNOWN_PERMISSION: "UNKNOWN_PERMISSION",
    INVALID_USER_DETAILS: "INVALID_USER_DETAILS",
    PASSWORD_TOO_SHORT: "PASSWORD_TOO_SHORT",
    PASSWORD_REJECTED: "PASSWORD_REJECTED",
    USERNAME_UNAVAILABLE: "USERNAME_UNAVAILABLE",
  };
  const matched = Object.entries(knownErrors).find(([databaseCode]) => message.includes(databaseCode));
  return new AccessManagementError(matched?.[1] ?? "MANAGEMENT_OPERATION_FAILED");
}

function toAssuranceLevel(value: string | null): AssuranceLevel {
  return value === "aal2" ? "aal2" : "aal1";
}

/**
 * Supabase-specific identity transport. Feature/UI code should depend on this
 * narrow API rather than Supabase response shapes (D-105 and D-107).
 */
export class SupabaseAccessAdapter {
  readonly #client: SupabaseBrowserClient;
  readonly #url: string;
  readonly #publishableKey: string;

  constructor(client: SupabaseBrowserClient = getSupabaseBrowserClient()) {
    const configuration = getSupabaseBrowserConfiguration();
    this.#client = client;
    this.#url = configuration.url;
    this.#publishableKey = configuration.publishableKey;
  }

  async signInWithUsername(
    username: string,
    password: string,
    accessMode: NamedAccessMode,
  ): Promise<UsernameSignInResult> {
    const response = await fetch(`${this.#url}/functions/v1/username-login`, {
      method: "POST",
      headers: {
        apikey: this.#publishableKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ username, password, accessMode }),
    });
    if (!response.ok) {
      throw new Error("USERNAME_OR_PASSWORD_INVALID");
    }

    const login = (await response.json()) as OrdinaryLoginResponse | RecoveryLoginResponse | MfaRecoveryLoginResponse | OwnerBreakGlassLoginResponse;
    if ("ownerBreakGlassRequired" in login) {
      const { error } = await this.#client.auth.setSession({ access_token: login.accessToken, refresh_token: login.refreshToken });
      if (error) throw new Error("SESSION_ESTABLISHMENT_FAILED");
      return { recoveryRequired: true, recoveryKind: "owner-break-glass", recoveryCaseId: login.recoveryCaseId };
    }
    if ("mfaRecoveryRequired" in login) {
      const { error } = await this.#client.auth.setSession({
        access_token: login.accessToken,
        refresh_token: login.refreshToken,
      });
      if (error) throw new Error("SESSION_ESTABLISHMENT_FAILED");
      return {
        recoveryRequired: true,
        recoveryKind: "mfa",
        recoveryCaseId: login.recoveryCaseId,
        remainingFactorRequired: login.remainingFactorRequired,
      };
    }
    if ("recoveryCapability" in login) {
      return { ...login, recoveryKind: "password" };
    }
    const { error: sessionError } = await this.#client.auth.setSession({
      access_token: login.accessToken,
      refresh_token: login.refreshToken,
    });
    if (sessionError) throw new Error("SESSION_ESTABLISHMENT_FAILED");

    const { data, error } = await this.#client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw new Error("ASSURANCE_LEVEL_UNAVAILABLE");
    return {
      recoveryRequired: false,
      requiresMfa: login.requiresMfa,
      assuranceLevel: toAssuranceLevel(data.currentLevel),
    };
  }

  async listManagedMfaFactors(userReference: string): Promise<readonly ManagedMfaFactor[]> {
    const payload = await this.#authenticatedFunction<{ factors?: ManagedMfaFactor[] }>(
      "list-managed-mfa-factors", { userReference },
    );
    if (!payload.factors) throw new AccessManagementError("MANAGEMENT_OPERATION_FAILED");
    return payload.factors;
  }

  async startMfaRecovery(
    userReference: string,
    factorId: string,
    verificationMethod: IdentityVerificationMethod,
  ): Promise<{ readonly remainingFactorRequired: boolean }> {
    let payload: { code?: string; started?: boolean; remainingFactorRequired?: boolean };
    try {
      payload = await this.#authenticatedFunction("start-mfa-recovery", { userReference, factorId, verificationMethod });
    } catch {
      // A lost response does not prove that session revocation did not occur.
      throw new AccessManagementError("MFA_RECOVERY_STATUS_UNCERTAIN");
    }
    if (payload.code === "OWNER_BREAK_GLASS_REQUIRED") {
      throw new AccessManagementError("OWNER_BREAK_GLASS_REQUIRED");
    }
    if (payload.code === "MFA_RECOVERY_IN_PROGRESS") {
      throw new AccessManagementError("MFA_RECOVERY_IN_PROGRESS");
    }
    if (payload.started !== true || typeof payload.remainingFactorRequired !== "boolean") {
      throw new AccessManagementError("MFA_RECOVERY_STATUS_UNCERTAIN");
    }
    return { remainingFactorRequired: payload.remainingFactorRequired };
  }

  async confirmMfaRecoveryFactor(recoveryCaseId: string): Promise<void> {
    const payload = await this.#authenticatedFunction<{ confirmed?: boolean }>(
      "confirm-mfa-recovery-factor", { recoveryCaseId },
    );
    if (payload.confirmed !== true) throw new Error("MFA_RECOVERY_FAILED");
  }

  async enrollRecoveryTotp(recoveryCaseId: string) {
    const payload = await this.#authenticatedFunction<{
      id?: string; totp?: { qr_code: string; secret: string };
    }>("mfa-recovery-audit-proxy", { action: "enrollment", recoveryCaseId });
    if (!payload.id || !payload.totp) throw new Error("MFA_ENROLLMENT_FAILED");
    return { factorId: payload.id, qrCode: `data:image/svg+xml;utf-8,${payload.totp.qr_code}`, secret: payload.totp.secret };
  }

  async verifyRecoveryTotp(recoveryCaseId: string, factorId: string, code: string): Promise<void> {
    const payload = await this.#authenticatedFunction<{ accessToken?: string; refreshToken?: string }>(
      "mfa-recovery-audit-proxy", { action: "verification", recoveryCaseId, factorId, code },
    );
    if (!payload.accessToken || !payload.refreshToken) throw new Error("MFA_CODE_INVALID");
    const { error } = await this.#client.auth.setSession({ access_token: payload.accessToken, refresh_token: payload.refreshToken });
    if (error) throw new Error("SESSION_ESTABLISHMENT_FAILED");
  }

  async completeMfaRecovery(recoveryCaseId: string, replacementFactorId: string): Promise<void> {
    const payload = await this.#authenticatedFunction<{ completed?: boolean }>(
      "complete-mfa-recovery", { recoveryCaseId, replacementFactorId },
    );
    if (payload.completed !== true) throw new Error("MFA_RECOVERY_FAILED");
    await this.signOutCurrent();
  }

  async #authenticatedFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
    const { data } = await this.#client.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) throw new AccessManagementError("MANAGEMENT_OPERATION_FAILED");
    const response = await fetch(`${this.#url}/functions/v1/${name}`, {
      method: "POST",
      headers: {
        apikey: this.#publishableKey,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const payload = await response.json() as T;
    if (!response.ok) return payload;
    return payload;
  }

  async startPasswordReset(
    userReference: string,
    verificationMethod: IdentityVerificationMethod,
  ): Promise<PasswordResetReveal> {
    const { data } = await this.#client.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) throw new AccessManagementError("MANAGEMENT_OPERATION_FAILED");
    const response = await fetch(`${this.#url}/functions/v1/start-password-reset`, {
      method: "POST",
      headers: {
        apikey: this.#publishableKey,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ userReference, verificationMethod }),
    });
    const payload = await response.json() as Partial<PasswordResetReveal>;
    if (!response.ok || !payload.temporaryPassword || !payload.expiresAt) {
      throw new AccessManagementError("MANAGEMENT_OPERATION_FAILED");
    }
    return { temporaryPassword: payload.temporaryPassword, expiresAt: payload.expiresAt };
  }

  async completePasswordRecovery(capability: string, password: string): Promise<void> {
    const response = await fetch(`${this.#url}/functions/v1/complete-password-recovery`, {
      method: "POST",
      headers: { apikey: this.#publishableKey, "Content-Type": "application/json" },
      body: JSON.stringify({ capability, password }),
    });
    const payload = await response.json() as { code?: string; completed?: boolean };
    if (!response.ok || payload.completed !== true) {
      if (payload.code === "PASSWORD_TOO_SHORT" || payload.code === "PASSWORD_REJECTED") {
        throw new AccessManagementError(payload.code);
      }
      throw new AccessManagementError("MANAGEMENT_OPERATION_FAILED");
    }
  }

  async startOwnerBreakGlass(username: string, packIdentifier: string, recoveryKey: string) {
    const response = await fetch(`${this.#url}/functions/v1/start-owner-break-glass`, {
      method: "POST", headers: { apikey: this.#publishableKey, "Content-Type": "application/json" },
      body: JSON.stringify({ username, packIdentifier, recoveryKey }),
    });
    const payload = await response.json() as { capability?: string; expiresAt?: string };
    if (!response.ok || !payload.capability || !payload.expiresAt) throw new Error("RECOVERY_UNAVAILABLE");
    return { capability: payload.capability, expiresAt: payload.expiresAt };
  }

  async completeOwnerBreakGlassPassword(capability: string, password: string): Promise<void> {
    const response = await fetch(`${this.#url}/functions/v1/complete-owner-break-glass-password`, {
      method: "POST", headers: { apikey: this.#publishableKey, "Content-Type": "application/json" },
      body: JSON.stringify({ capability, password }),
    });
    const payload = await response.json() as { code?: string; completed?: boolean };
    if (!response.ok || payload.completed !== true) {
      if (payload.code === "PASSWORD_TOO_SHORT" || payload.code === "PASSWORD_REJECTED") throw new AccessManagementError(payload.code);
      throw new Error("RECOVERY_FAILED");
    }
  }

  async enrollOwnerRecoveryTotp(recoveryCaseId: string) {
    const payload = await this.#authenticatedFunction<{ id?: string; totp?: { qr_code: string; secret: string } }>(
      "owner-break-glass-factor-proxy", { action: "enrollment", recoveryCaseId },
    );
    if (!payload.id || !payload.totp) throw new Error("MFA_ENROLLMENT_FAILED");
    return { factorId: payload.id, qrCode: `data:image/svg+xml;utf-8,${payload.totp.qr_code}`, secret: payload.totp.secret };
  }

  async verifyOwnerRecoveryTotp(recoveryCaseId: string, factorId: string, code: string): Promise<void> {
    const payload = await this.#authenticatedFunction<{ accessToken?: string; refreshToken?: string }>(
      "owner-break-glass-factor-proxy", { action: "verification", recoveryCaseId, factorId, code },
    );
    if (!payload.accessToken || !payload.refreshToken) throw new Error("MFA_CODE_INVALID");
    const { error } = await this.#client.auth.setSession({ access_token: payload.accessToken, refresh_token: payload.refreshToken });
    if (error) throw new Error("SESSION_ESTABLISHMENT_FAILED");
  }

  async generateOwnerReplacementPack(recoveryCaseId: string): Promise<BreakGlassPackReveal> {
    const pack = await this.#authenticatedFunction<Partial<BreakGlassPackReveal>>("finish-owner-break-glass", { action: "generate", recoveryCaseId });
    if (!pack.packId || !pack.packIdentifier || !pack.recoveryKey) throw new Error("RECOVERY_FAILED");
    return pack as BreakGlassPackReveal;
  }

  async confirmOwnerReplacementPack(recoveryCaseId: string, factorId: string, packId: string): Promise<void> {
    const payload = await this.#authenticatedFunction<{ completed?: boolean }>("finish-owner-break-glass", {
      action: "confirm", recoveryCaseId, factorId, packId,
    });
    if (payload.completed !== true) throw new Error("RECOVERY_FAILED");
    await this.signOutCurrent();
  }

  async getOwnerBreakGlassStatus(): Promise<{ packIdentifier: string; packStatus: string } | null> {
    const payload = await this.#authenticatedFunction<{ pack?: { pack_identifier: string; pack_status: string } | null }>(
      "manage-owner-break-glass-pack", { action: "status" },
    );
    return payload.pack ? { packIdentifier: payload.pack.pack_identifier, packStatus: payload.pack.pack_status } : null;
  }

  async generateOwnerBreakGlassPack(): Promise<BreakGlassPackReveal> {
    const pack = await this.#authenticatedFunction<Partial<BreakGlassPackReveal>>("manage-owner-break-glass-pack", { action: "generate" });
    if (!pack.packId || !pack.packIdentifier || !pack.recoveryKey) throw new Error("BREAK_GLASS_FAILED");
    return pack as BreakGlassPackReveal;
  }

  async confirmOwnerBreakGlassPack(packId: string): Promise<void> {
    const payload = await this.#authenticatedFunction<{ confirmed?: boolean }>("manage-owner-break-glass-pack", { action: "confirm", packId });
    if (payload.confirmed !== true) throw new Error("BREAK_GLASS_FAILED");
  }

  async listVerifiedTotpFactors() {
    const { data, error } = await this.#client.auth.mfa.listFactors();
    if (error) throw new Error("MFA_FACTORS_UNAVAILABLE");
    return data.totp;
  }

  /** Calls the listener when this browser signs in or out (including other screens' sign-outs). */
  onSessionChange(listener: () => void): () => void {
    const { data } = this.#client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") setTimeout(listener, 0);
    });
    return () => { data.subscription.unsubscribe(); };
  }

  /** True when this browser holds a stored sign-in, whether or not it is still authorized. */
  async hasStoredSession(): Promise<boolean> {
    const { data } = await this.#client.auth.getSession();
    return Boolean(data.session);
  }

  /**
   * The current account from the unchanged access context. Returns null when the
   * database does not authorize this session (revoked, deactivated or signed out);
   * throws when the check itself fails, for example offline.
   */
  async getMyAccount(): Promise<MyAccount | null> {
    const [result, owner] = await Promise.all([
      this.#client.rpc("get_my_access_context"),
      this.#client.rpc("am_i_designated_owner"),
    ]);
    if (result.error) throw new Error("ACCESS_CONTEXT_UNAVAILABLE");
    const row = (result.data as unknown as {
      username: string;
      display_name: string;
      assurance_level: string;
      session_reference: string | null;
      permission_codes: string[] | null;
    }[] | null)?.[0];
    if (!row) return null;
    return {
      username: row.username,
      displayName: row.display_name,
      assuranceLevel: row.assurance_level,
      sessionReference: row.session_reference,
      permissionCodes: row.permission_codes ?? [],
      isOwner: !owner.error && (owner.data as unknown) === true,
    };
  }

  async getProtectedAccessState(permission: string): Promise<"denied" | "challenge" | "ready"> {
    if (permission === "owner.import_preview") {
      const result = await this.#client.rpc("import_preview_access");
      const access: unknown = result.data;
      return !result.error && (access === "ready" || access === "challenge") ? access : "denied";
    }
    const result = await this.#client.rpc("get_my_access_context");
    const context = (result.data as unknown as { permission_codes: string[]; assurance_level: string }[] | null)?.[0];
    if (result.error || !context || !context.permission_codes.includes(permission)) return "denied";
    return context.assurance_level === "aal2" ? "ready" : "challenge";
  }

  async enrollTotp(friendlyName: string) {
    const { data, error } = await this.#client.auth.mfa.enroll({
      factorType: "totp",
      friendlyName,
    });
    if (error) throw new Error("MFA_ENROLLMENT_FAILED");
    return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
  }

  async verifyTotp(factorId: string, code: string): Promise<void> {
    const { data: challenge, error: challengeError } = await this.#client.auth.mfa.challenge({ factorId });
    if (challengeError) throw new Error("MFA_CHALLENGE_FAILED");
    const { error: verifyError } = await this.#client.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code,
    });
    if (verifyError) throw new Error("MFA_CODE_INVALID");
  }

  async listMySessions(): Promise<readonly NamedSessionSummary[]> {
    const result = await this.#client.rpc("list_my_sessions");
    if (result.error) throw new Error("SESSION_LIST_UNAVAILABLE");
    const rows = result.data as unknown as SessionRow[] | null;
    return (rows ?? []).map((row) => ({
      sessionReference: row.session_reference,
      createdAt: row.created_at,
      lastRefreshedAt: row.last_refreshed_at,
      assuranceLevel: row.assurance_level,
      isCurrent: row.is_current,
      isRevoked: row.is_revoked,
    }));
  }

  async revokeMySession(sessionReference: string): Promise<void> {
    const { error } = await this.#client.rpc("revoke_my_session", {
      target_session_id: sessionReference,
    });
    if (error) throw new Error("SESSION_REVOCATION_FAILED");

    const { data } = await this.#client.auth.getSession();
    if (data.session?.access_token) {
      const claims = JSON.parse(atob(data.session.access_token.split(".")[1] ?? "")) as {
        session_id?: string;
      };
      if (claims.session_id === sessionReference) {
        await this.#client.auth.signOut({ scope: "local" });
      }
    }
  }

  async listManagedUsers(): Promise<readonly ManagedUserSummary[]> {
    const result = await this.#client.rpc("list_managed_users");
    if (result.error) throw new Error("MANAGED_USER_LIST_UNAVAILABLE");
    const rows = result.data as unknown as ManagedUserRow[] | null;
    return (rows ?? []).map((row) => ({
      userReference: row.user_reference,
      username: row.username,
      displayName: row.display_name,
      contactEmail: row.contact_email,
      isActive: row.is_active,
      permissionCodes: row.permission_codes ?? [],
      activeSessionCount: Number(row.active_session_count),
    }));
  }

  async listPermissionDefinitions(): Promise<readonly PermissionDefinition[]> {
    const result = await this.#client.rpc("list_permission_definitions");
    if (result.error) throw new Error("PERMISSION_DEFINITION_LIST_UNAVAILABLE");
    const rows = result.data as unknown as PermissionDefinitionRow[] | null;
    return (rows ?? []).map((row) => ({ code: row.code, description: row.description }));
  }

  async setManagedUserActive(userReference: string, isActive: boolean): Promise<void> {
    const { error } = await this.#client.rpc("set_managed_user_active", {
      target_user_id: userReference,
      requested_active: isActive,
    });
    if (error) throw mapManagementError(error.message);
  }

  async createManagedUser(input: CreateManagedUserInput): Promise<string> {
    const { data: sessionData } = await this.#client.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) throw new AccessManagementError("MANAGEMENT_OPERATION_FAILED");

    const response = await fetch(`${this.#url}/functions/v1/create-managed-user`, {
      method: "POST",
      headers: {
        apikey: this.#publishableKey,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    });
    const payload = await response.json() as { code?: string; userReference?: string };
    if (!response.ok || !payload.userReference) {
      throw mapManagementError(payload.code ?? "MANAGEMENT_OPERATION_FAILED");
    }
    return payload.userReference;
  }

  async replaceManagedUserPermissions(
    userReference: string,
    permissionCodes: readonly string[],
  ): Promise<void> {
    const { error } = await this.#client.rpc("replace_managed_user_permissions", {
      target_user_id: userReference,
      requested_permission_codes: [...permissionCodes],
    });
    if (error) throw mapManagementError(error.message);
  }

  async listUserSessions(userReference: string): Promise<readonly ManagedSessionSummary[]> {
    const result = await this.#client.rpc("list_user_sessions", {
      target_user_id: userReference,
    });
    if (result.error) throw new Error("MANAGED_SESSION_LIST_UNAVAILABLE");
    const rows = result.data as unknown as ManagedSessionRow[] | null;
    return (rows ?? []).map((row) => ({
      sessionReference: row.session_reference,
      createdAt: row.created_at,
      lastRefreshedAt: row.last_refreshed_at,
      assuranceLevel: row.assurance_level,
      isRevoked: row.is_revoked,
    }));
  }

  /** Returns how many sessions were revoked (0 when there was nothing to revoke). */
  async revokeUserSessions(userReference: string): Promise<number> {
    const result = await this.#client.rpc("revoke_user_sessions", {
      target_user_id: userReference,
      revocation_reason: "owner_requested",
    });
    if (result.error) throw new Error("MANAGED_SESSION_REVOCATION_FAILED");
    const revoked: unknown = result.data;
    return typeof revoked === "number" ? revoked : 0;
  }

  async signOutCurrent(): Promise<void> {
    const { error } = await this.#client.auth.signOut({ scope: "local" });
    if (error) throw new Error("SIGN_OUT_FAILED");
  }

  async signOutAll(): Promise<void> {
    const { error } = await this.#client.auth.signOut({ scope: "global" });
    if (error) throw new Error("SIGN_OUT_FAILED");
  }
}
