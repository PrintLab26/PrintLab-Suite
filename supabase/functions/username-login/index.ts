import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { capabilityDigest, generateRecoveryCapability } from "../_shared/recovery-credentials.ts";

const allowedOrigins = new Set(
  (Deno.env.get("PRINTLAB_ALLOWED_ORIGINS") ?? "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

function corsHeaders(origin: string | null) {
  const allowedOrigin = origin && allowedOrigins.has(origin) ? origin : "http://127.0.0.1:5173";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function jsonResponse(origin: string | null, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

function publishableKey() {
  const direct = Deno.env.get("SUPABASE_ANON_KEY");
  if (direct) return direct;
  const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}") as Record<string, string>;
  return keys.default;
}

function sessionIdFromAccessToken(accessToken: string): string {
  const payload = accessToken.split(".")[1];
  if (!payload) throw new Error("Missing JWT payload");
  const normalized = payload.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const claims = JSON.parse(atob(padded)) as { session_id?: string };
  if (!claims.session_id) throw new Error("Missing session reference");
  return claims.session_id;
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST") return jsonResponse(origin, { error: "Sign-in failed." }, 405);
  if (origin && !allowedOrigins.has(origin)) return jsonResponse(origin, { error: "Sign-in failed." }, 403);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey = publishableKey();
  if (!supabaseUrl || !serviceRoleKey || !publicKey) {
    return jsonResponse(origin, { error: "Sign-in failed." }, 503);
  }

  let normalizedUsername = "";
  try {
    const input = (await request.json()) as {
      username?: unknown;
      password?: unknown;
      accessMode?: unknown;
    };
    normalizedUsername = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
    const password = typeof input.password === "string" ? input.password : "";
    const validMode = input.accessMode === "named_onsite" || input.accessMode === "named_remote";
    // A caller-supplied location is not trusted workstation evidence.
    const accessMode = "named_remote";

    if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(normalizedUsername) || !password || !validMode) {
      return jsonResponse(origin, { error: "Sign-in failed." }, 401);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data: profile } = await admin
      .from("user_profiles")
      .select("user_id")
      .eq("normalized_username", normalizedUsername)
      .eq("is_active", true)
      .maybeSingle();
    if (!profile) {
      await admin.rpc("append_security_audit_event", {
        actor_user_id: null,
        actor_context: "attempted_account",
        action_code: "auth.sign_in",
        result_code: "failed",
        target_type: "username",
        target_reference: normalizedUsername,
        safe_metadata: { reason: "generic_auth_failure" },
      });
      return jsonResponse(origin, { error: "Sign-in failed." }, 401);
    }

    const { data: authUser, error: authUserError } = await admin.auth.admin.getUserById(profile.user_id);
    const internalEmail = authUser.user?.email;
    if (authUserError || !internalEmail) return jsonResponse(origin, { error: "Sign-in failed." }, 401);

    const authClient = createClient(supabaseUrl, publicKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data: signIn, error: signInError } = await authClient.auth.signInWithPassword({
      email: internalEmail,
      password,
    });
    if (signInError || !signIn.session) {
      await admin.rpc("append_security_audit_event", {
        actor_user_id: null,
        actor_context: "attempted_account",
        action_code: "auth.sign_in",
        result_code: "failed",
        target_type: "username",
        target_reference: normalizedUsername,
        safe_metadata: { reason: "generic_auth_failure" },
      });
      return jsonResponse(origin, { error: "Sign-in failed." }, 401);
    }

    const sessionId = sessionIdFromAccessToken(signIn.session.access_token);
    const recoveryCapability = generateRecoveryCapability();
    const recoveryDigest = await capabilityDigest(recoveryCapability);
    const { data: redeemed, error: redeemError } = await admin.rpc("redeem_password_reset", {
      p_target_user_id: profile.user_id,
      p_provider_session_id: sessionId,
      p_capability_digest: recoveryDigest,
    });
    if (redeemError) return jsonResponse(origin, { error: "Sign-in failed." }, 503);
    const recovery = (redeemed as {
      recovery_case_id: string;
      capability_expires_at: string;
    }[] | null)?.[0];
    if (recovery) {
      // The provider session is never returned to the browser. Best-effort
      // provider sign-out complements the authoritative Suite revocation made
      // by redeem_password_reset.
      await authClient.auth.signOut({ scope: "global" });
      return jsonResponse(origin, {
        recoveryRequired: true,
        recoveryCapability,
        recoveryExpiresAt: recovery.capability_expires_at,
      });
    }

    const { data: resetBlocksOrdinary, error: resetGateError } = await admin.rpc(
      "password_reset_blocks_ordinary_sign_in",
      { p_target_user_id: profile.user_id },
    );
    if (resetGateError || resetBlocksOrdinary === true) {
      await authClient.auth.signOut({ scope: "global" });
      return jsonResponse(origin, { error: "Sign-in failed." }, 401);
    }

    const { data: mfaRecoveryRows, error: mfaRecoveryError } = await admin.rpc(
      "bind_mfa_recovery_sign_in",
      { p_target_user_id: profile.user_id, p_provider_session_id: sessionId },
    );
    if (mfaRecoveryError) {
      await authClient.auth.signOut({ scope: "global" });
      return jsonResponse(origin, { error: "Sign-in failed." }, 503);
    }
    const mfaRecovery = (mfaRecoveryRows as {
      recovery_case_id: string;
      remaining_factor_required: boolean;
    }[] | null)?.[0];
    if (mfaRecovery) {
      return jsonResponse(origin, {
        mfaRecoveryRequired: true,
        accessToken: signIn.session.access_token,
        refreshToken: signIn.session.refresh_token,
        recoveryCaseId: mfaRecovery.recovery_case_id,
        remainingFactorRequired: mfaRecovery.remaining_factor_required,
      });
    }

    const { data: ownerRecoveryRows, error: ownerRecoveryError } = await admin.rpc(
      "bind_owner_break_glass_sign_in",
      { p_target_user_id: profile.user_id, p_provider_session_id: sessionId },
    );
    if (ownerRecoveryError) {
      await authClient.auth.signOut({ scope: "global" });
      return jsonResponse(origin, { error: "Sign-in failed." }, 503);
    }
    const ownerRecovery = (ownerRecoveryRows as { recovery_case_id: string }[] | null)?.[0];
    if (ownerRecovery) {
      return jsonResponse(origin, {
        ownerBreakGlassRequired: true,
        accessToken: signIn.session.access_token,
        refreshToken: signIn.session.refresh_token,
        recoveryCaseId: ownerRecovery.recovery_case_id,
      });
    }

    const { error: contextError } = await admin.from("session_access_contexts").upsert({
      session_id: sessionId,
      user_id: profile.user_id,
      access_mode: accessMode,
    });
    if (contextError) return jsonResponse(origin, { error: "Sign-in failed." }, 503);

    // D-140: password is sufficient for ordinary sign-in. Protected actions
    // remain independently guarded by permission and AAL2.
    const requiresMfa = false;

    await admin.rpc("append_security_audit_event", {
      actor_user_id: profile.user_id,
      actor_context: "named_user",
      action_code: "auth.sign_in",
      result_code: "succeeded",
      target_type: "session",
      target_reference: sessionId,
      safe_metadata: { access_mode: accessMode, requires_mfa: requiresMfa },
    });

    return jsonResponse(origin, {
      accessToken: signIn.session.access_token,
      refreshToken: signIn.session.refresh_token,
      requiresMfa,
    });
  } catch {
    // Deliberately generic: never disclose whether a username exists or emit a
    // password/provider payload into logs or the response.
    return jsonResponse(origin, { error: "Sign-in failed." }, 401);
  }
});
