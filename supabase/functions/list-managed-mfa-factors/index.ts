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
    const input = await request.json() as { userReference?: unknown };
    const userReference = typeof input.userReference === "string" ? input.userReference : "";
    const claims = sessionClaims(token);
    const { data: identity, error: identityError } = await admin.auth.getUser(token);
    if (!userReference || !claims.sessionId || claims.aal !== "aal2" || identityError || !identity.user) {
      return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 403);
    }
    const { data: authorized } = await admin.rpc("manager_session_is_trusted", {
      p_actor_user_id: identity.user.id,
      p_actor_session_id: claims.sessionId,
    });
    if (authorized !== true) return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 403);
    const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: userReference });
    if (error) return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 400);
    return jsonResponse(origin, {
      factors: data.factors
        .filter((factor) => factor.factor_type === "totp" && factor.status === "verified")
        .map((factor) => ({
          id: factor.id,
          friendlyName: factor.friendly_name ?? null,
          createdAt: factor.created_at,
        })),
    });
  } catch {
    return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 400);
  }
});
