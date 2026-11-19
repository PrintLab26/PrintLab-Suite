import { createClient } from "@supabase/supabase-js";
import type { AssuranceLevel } from "../../../domain/access/accessPolicy";

export type NamedAccessMode = "named_onsite" | "named_remote";

export interface NamedSessionSummary {
  readonly sessionReference: string;
  readonly createdAt: string;
  readonly lastRefreshedAt: string | null;
  readonly assuranceLevel: AssuranceLevel;
  readonly isCurrent: boolean;
  readonly isRevoked: boolean;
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

export type UsernameSignInResult =
  | { readonly recoveryRequired: false; readonly requiresMfa: boolean; readonly assuranceLevel: AssuranceLevel }
  | { readonly recoveryRequired: true; readonly recoveryCapability: string; readonly recoveryExpiresAt: string };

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

function browserConfiguration() {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!url || !publishableKey) {
    throw new Error("PrintLab Suite development access is not configured.");
  }
  return { url, publishableKey };
}

function createBrowserClient() {
  const { url, publishableKey } = browserConfiguration();
  return createClient(url, publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
}

type BrowserClient = ReturnType<typeof createBrowserClient>;

let sharedClient: BrowserClient | null = null;

function getSharedBrowserClient(): BrowserClient {
  sharedClient ??= createBrowserClient();
  return sharedClient;
}

function toAssuranceLevel(value: string | null): AssuranceLevel {
  return value === "aal2" ? "aal2" : "aal1";
}

/**
 * Supabase-specific identity transport. Feature/UI code should depend on this
 * narrow API rather than Supabase response shapes (D-105 and D-107).
 */
export class SupabaseAccessAdapter {
  readonly #client: BrowserClient;
  readonly #url: string;
  readonly #publishableKey: string;

  constructor(client: BrowserClient = getSharedBrowserClient()) {
    const configuration = browserConfiguration();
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

    const login = (await response.json()) as OrdinaryLoginResponse | RecoveryLoginResponse;
    if ("recoveryCapability" in login) {
      return login;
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

  async listVerifiedTotpFactors() {
    const { data, error } = await this.#client.auth.mfa.listFactors();
    if (error) throw new Error("MFA_FACTORS_UNAVAILABLE");
    return data.totp;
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

  async revokeUserSessions(userReference: string): Promise<void> {
    const { error } = await this.#client.rpc("revoke_user_sessions", {
      target_user_id: userReference,
      revocation_reason: "owner_requested",
    });
    if (error) throw new Error("MANAGED_SESSION_REVOCATION_FAILED");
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
