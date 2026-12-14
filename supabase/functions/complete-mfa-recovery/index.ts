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
    const input = await request.json() as { recoveryCaseId?: unknown; replacementFactorId?: unknown };
    const recoveryCaseId = typeof input.recoveryCaseId === "string" ? input.recoveryCaseId : "";
    const replacementFactorId = typeof input.replacementFactorId === "string" ? input.replacementFactorId : "";
    const claims = sessionClaims(token);
    const { data: identity, error: identityError } = await admin.auth.getUser(token);
    if (!recoveryCaseId || !replacementFactorId || !claims.sessionId || claims.aal !== "aal2" || identityError || !identity.user) {
      return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 403);
    }
    const { data: factors, error: factorsError } = await admin.auth.admin.mfa.listFactors({ userId: identity.user.id });
    const replacement = factors?.factors.find((factor) =>
      factor.id === replacementFactorId && factor.factor_type === "totp" && factor.status === "verified"
    );
    if (factorsError || !replacement) return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 403);
    const { data, error } = await admin.rpc("complete_mfa_recovery", {
      p_target_user_id: identity.user.id,
      p_provider_session_id: claims.sessionId,
      p_recovery_case_id: recoveryCaseId,
      p_replacement_factor_id: replacementFactorId,
    });
    if (error || data !== true) return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 403);
    return jsonResponse(origin, { completed: true });
  } catch {
    return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 400);
  }
});
