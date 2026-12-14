import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  allowedOrigins, bearerToken, corsHeaders, jsonResponse, recoveryAdmin, sessionClaims,
} from "../_shared/recovery-request.ts";

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST" || (origin && !allowedOrigins.has(origin))) {
    return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 403);
  }
  const token = bearerToken(request);
  const admin = recoveryAdmin();
  if (!token || !admin) return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 401);
  try {
    const input = await request.json() as {
      userReference?: unknown;
      factorId?: unknown;
      verificationMethod?: unknown;
    };
    const userReference = typeof input.userReference === "string" ? input.userReference : "";
    const factorId = typeof input.factorId === "string" ? input.factorId : "";
    const verificationMethod = input.verificationMethod === "in_person" || input.verificationMethod === "known_phone"
      ? input.verificationMethod
      : null;
    const claims = sessionClaims(token);
    const { data: identity, error: identityError } = await admin.auth.getUser(token);
    if (!userReference || !factorId || !verificationMethod || !claims.sessionId || claims.aal !== "aal2" || identityError || !identity.user) {
      return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 403);
    }
    const { data: factors, error: factorsError } = await admin.auth.admin.mfa.listFactors({ userId: userReference });
    const verified = factors?.factors.filter((factor) => factor.factor_type === "totp" && factor.status === "verified") ?? [];
    if (factorsError || !verified.some((factor) => factor.id === factorId)) {
      return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 400);
    }
    const remainingFactorRequired = verified.some((factor) => factor.id !== factorId);
    const { data: started, error: startError } = await admin.rpc("begin_mfa_recovery", {
      p_actor_user_id: identity.user.id,
      p_actor_session_id: claims.sessionId,
      p_target_user_id: userReference,
      p_lost_factor_id: factorId,
      p_remaining_factor_required: remainingFactorRequired,
      p_verification_method: verificationMethod,
    });
    const recovery = (started as { recovery_case_id: string }[] | null)?.[0];
    if (startError || !recovery) {
      const ownerDenied = startError?.message.includes("PRINTLAB_OWNER_BREAK_GLASS_REQUIRED");
      const inProgress = startError?.message.includes("PRINTLAB_MFA_RECOVERY_IN_PROGRESS");
      return jsonResponse(origin, { code: ownerDenied ? "OWNER_BREAK_GLASS_REQUIRED" : inProgress ? "MFA_RECOVERY_IN_PROGRESS" : "MFA_RECOVERY_FAILED" }, inProgress ? 409 : 403);
    }
    const { error: deleteError } = await admin.auth.admin.mfa.deleteFactor({ id: factorId, userId: userReference });
    if (deleteError) {
      await admin.rpc("mark_mfa_recovery_provider_cleanup", {
        p_recovery_case_id: recovery.recovery_case_id,
        p_actor_user_id: identity.user.id,
      });
      return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED", safeReference: recovery.recovery_case_id }, 503);
    }
    const { data: marked, error: markError } = await admin.rpc("mark_mfa_factor_revoked", {
      p_recovery_case_id: recovery.recovery_case_id,
      p_actor_user_id: identity.user.id,
    });
    if (markError || marked !== true) {
      await admin.rpc("mark_mfa_recovery_provider_cleanup", {
        p_recovery_case_id: recovery.recovery_case_id,
        p_actor_user_id: identity.user.id,
      });
      return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED", safeReference: recovery.recovery_case_id }, 503);
    }
    return jsonResponse(origin, { started: true, remainingFactorRequired });
  } catch {
    return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 400);
  }
});
