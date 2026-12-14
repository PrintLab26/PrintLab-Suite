import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { allowedOrigins, bearerToken, corsHeaders, jsonResponse, recoveryAdmin, sessionClaims } from "../_shared/recovery-request.ts";

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST" || (origin && !allowedOrigins.has(origin))) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 403);
  const token = bearerToken(request); const admin = recoveryAdmin();
  const url = Deno.env.get("SUPABASE_URL"); const publicKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!token || !admin || !url || !publicKey) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 401);
  try {
    const input = await request.json() as { action?: unknown; recoveryCaseId?: unknown; factorId?: unknown; code?: unknown };
    const action = input.action === "enrollment" || input.action === "verification" ? input.action : null;
    const caseId = typeof input.recoveryCaseId === "string" ? input.recoveryCaseId : "";
    const factorId = typeof input.factorId === "string" ? input.factorId : "";
    const code = typeof input.code === "string" ? input.code : "";
    const claims = sessionClaims(token); const identity = await admin.auth.getUser(token); const userId = identity.data.user?.id;
    if (!action || !caseId || !claims.sessionId || !userId || identity.error) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 403);
    const authorized = await admin.rpc("owner_break_glass_session_authorized", {
      p_target_user_id: userId, p_session_id: claims.sessionId, p_recovery_case_id: caseId,
    });
    if (authorized.error || authorized.data !== true) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 403);
    const headers = { apikey: publicKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    let result: Response;
    if (action === "enrollment") {
      result = await fetch(`${url}/auth/v1/factors`, { method: "POST", headers,
        body: JSON.stringify({ factor_type: "totp", friendly_name: `PrintLab Suite owner recovery ${crypto.randomUUID()}` }) });
    } else {
      if (!/^[0-9a-f-]{36}$/i.test(factorId) || !/^[0-9]{6}$/.test(code)) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 400);
      const challenge = await fetch(`${url}/auth/v1/factors/${factorId}/challenge`, { method: "POST", headers, body: "{}" });
      if (!challenge.ok) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 400);
      const challengeData = await challenge.json() as { id?: string };
      result = await fetch(`${url}/auth/v1/factors/${factorId}/verify`, { method: "POST", headers,
        body: JSON.stringify({ challenge_id: challengeData.id, code }) });
    }
    await admin.rpc("append_security_audit_event", {
      actor_user_id: userId, actor_context: "named_user", action_code: `break_glass.factor_${action}`,
      result_code: result.ok ? "succeeded" : "failed", target_type: "recovery_case", target_reference: caseId,
      safe_metadata: {},
    });
    if (!result.ok) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 400);
    const body = await result.json();
    if (action === "enrollment") return jsonResponse(origin, { id: body.id, totp: { qr_code: body.totp?.qr_code, secret: body.totp?.secret } });
    return jsonResponse(origin, { accessToken: body.access_token, refreshToken: body.refresh_token });
  } catch { return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 400); }
});
