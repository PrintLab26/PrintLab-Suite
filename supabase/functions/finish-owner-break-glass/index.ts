import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { capabilityDigest, generateBreakGlassPack } from "../_shared/recovery-credentials.ts";
import { allowedOrigins, bearerToken, corsHeaders, jsonResponse, recoveryAdmin, sessionClaims } from "../_shared/recovery-request.ts";

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST" || (origin && !allowedOrigins.has(origin))) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 403);
  const token = bearerToken(request); const admin = recoveryAdmin();
  if (!token || !admin) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 401);
  try {
    const input = await request.json() as { action?: unknown; recoveryCaseId?: unknown; factorId?: unknown; packId?: unknown };
    const action = input.action === "generate" || input.action === "confirm" ? input.action : null;
    const caseId = typeof input.recoveryCaseId === "string" ? input.recoveryCaseId : "";
    const claims = sessionClaims(token); const identity = await admin.auth.getUser(token); const userId = identity.data.user?.id;
    if (!action || !caseId || !claims.sessionId || !userId || identity.error || claims.aal !== "aal2") return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 403);
    if (action === "generate") {
      const pack = generateBreakGlassPack();
      const result = await admin.rpc("stage_owner_replacement_pack", {
        p_target_user_id: userId, p_session_id: claims.sessionId, p_recovery_case_id: caseId,
        p_pack_identifier: pack.packIdentifier, p_verifier_digest: await capabilityDigest(pack.recoveryKey),
      });
      if (result.error || typeof result.data !== "string") return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 403);
      return jsonResponse(origin, { packId: result.data, ...pack });
    }
    const factorId = typeof input.factorId === "string" ? input.factorId : "";
    const packId = typeof input.packId === "string" ? input.packId : "";
    const result = await admin.rpc("confirm_owner_replacement_pack", {
      p_target_user_id: userId, p_session_id: claims.sessionId, p_recovery_case_id: caseId,
      p_pack_id: packId, p_replacement_factor_id: factorId,
    });
    if (result.error || result.data !== true) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 403);
    return jsonResponse(origin, { completed: true });
  } catch { return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 400); }
});
