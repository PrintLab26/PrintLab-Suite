import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  allowedOrigins, bearerToken, corsHeaders, jsonResponse, recoveryAdmin, sessionClaims,
} from "../_shared/recovery-request.ts";

// D-138: the code and provider payload are held only in request memory.
Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST" || (origin && !allowedOrigins.has(origin))) return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 403);
  const token = bearerToken(request);
  const admin = recoveryAdmin();
  const url = Deno.env.get("SUPABASE_URL");
  const publicKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!token || !admin || !url || !publicKey) return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 401);
  let auditUnexpectedFailure: (() => Promise<unknown>) | null = null;
  try {
    const input = await request.json() as { action?: unknown; recoveryCaseId?: unknown; factorId?: unknown; code?: unknown };
    const action = input.action === "enrollment" || input.action === "verification" ? input.action : null;
    const caseId = typeof input.recoveryCaseId === "string" ? input.recoveryCaseId : "";
    const factorId = typeof input.factorId === "string" ? input.factorId : "";
    const code = typeof input.code === "string" ? input.code : "";
    const claims = sessionClaims(token);
    const identity = await admin.auth.getUser(token);
    const userId = identity.data.user?.id;
    if (!action || !caseId || !claims.sessionId || identity.error || !userId ||
        (action === "verification" && (!/^[0-9a-f-]{36}$/i.test(factorId) || !/^[0-9]{6}$/.test(code)))) {
      return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 403);
    }
    const audit = async (eventAction: string, result: string) => admin.rpc("record_mfa_recovery_attempt", {
      p_user_id: userId, p_session_id: claims.sessionId, p_case_id: caseId, p_action: eventAction, p_result: result,
    });
    const authorized = await audit("authorization", "succeeded");
    if (authorized.error || authorized.data !== true) return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 403);
    auditUnexpectedFailure = async () => await audit(action, "failed");
    const headers = { apikey: publicKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    let result: Response;
    if (action === "enrollment") {
      // Supabase requires factor names to be unique per user. A fresh suffix
      // also permits another attempt after an interrupted enrollment.
      const friendlyName = `PrintLab Suite replacement ${crypto.randomUUID()}`;
      result = await fetch(`${url}/auth/v1/factors`, { method: "POST", headers, body: JSON.stringify({ factor_type: "totp", friendly_name: friendlyName }) });
    } else {
      const challenge = await fetch(`${url}/auth/v1/factors/${factorId}/challenge`, { method: "POST", headers, body: "{}" });
      if (!challenge.ok) {
        await audit(action, "failed");
        return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 400);
      }
      const challengeData = await challenge.json() as { id?: string };
      result = await fetch(`${url}/auth/v1/factors/${factorId}/verify`, { method: "POST", headers, body: JSON.stringify({ challenge_id: challengeData.id, code }) });
    }
    const recorded = await audit(action, result.ok ? "succeeded" : "failed");
    if (recorded.error || recorded.data !== true || !result.ok) return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 400);
    const body = await result.json();
    const evidencedFactorId = action === "enrollment" ? body.id : factorId;
    if (typeof evidencedFactorId !== "string") return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 400);
    const evidence = await admin.rpc("record_mfa_recovery_factor_evidence", {
      p_user_id: userId, p_session_id: claims.sessionId, p_case_id: caseId,
      p_factor_id: evidencedFactorId, p_event_type: action,
    });
    if (evidence.error || evidence.data !== true) return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 400);
    // Return only what the recovery client needs, never the full provider user.
    if (action === "enrollment") return jsonResponse(origin, { id: body.id, totp: { qr_code: body.totp?.qr_code, secret: body.totp?.secret } });
    return jsonResponse(origin, { accessToken: body.access_token, refreshToken: body.refresh_token });
  } catch {
    if (auditUnexpectedFailure) {
      try { await auditUnexpectedFailure(); } catch { /* The response stays generic if audit storage is unavailable. */ }
    }
    return jsonResponse(origin, { code: "MFA_RECOVERY_FAILED" }, 400);
  }
});
