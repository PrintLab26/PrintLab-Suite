import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { capabilityDigest, generateBreakGlassPack } from "../_shared/recovery-credentials.ts";
import { allowedOrigins, bearerToken, corsHeaders, jsonResponse, recoveryAdmin, sessionClaims } from "../_shared/recovery-request.ts";

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST" || (origin && !allowedOrigins.has(origin))) return jsonResponse(origin, { code: "BREAK_GLASS_FAILED" }, 403);
  const admin = recoveryAdmin(); const token = bearerToken(request);
  if (!admin || !token) return jsonResponse(origin, { code: "BREAK_GLASS_FAILED" }, 401);
  try {
    const input = await request.json() as { action?: unknown; packId?: unknown };
    const action = input.action === "status" || input.action === "generate" || input.action === "confirm" ? input.action : null;
    const claims = sessionClaims(token); const identity = await admin.auth.getUser(token); const userId = identity.data.user?.id;
    if (!action || !userId || !claims.sessionId || claims.aal !== "aal2" || identity.error) return jsonResponse(origin, { code: "BREAK_GLASS_FAILED" }, 403);
    if (action === "status") {
      const result = await admin.rpc("get_owner_break_glass_status", { p_owner_user_id: userId, p_owner_session_id: claims.sessionId });
      if (result.error) return jsonResponse(origin, { code: "BREAK_GLASS_FAILED" }, 403);
      return jsonResponse(origin, { pack: (result.data as unknown[] | null)?.[0] ?? null });
    }
    if (action === "generate") {
      const pack = generateBreakGlassPack(); const verifier = await capabilityDigest(pack.recoveryKey);
      const result = await admin.rpc("stage_owner_break_glass_pack", {
        p_owner_user_id: userId, p_owner_session_id: claims.sessionId,
        p_pack_identifier: pack.packIdentifier, p_verifier_digest: verifier,
      });
      if (result.error || typeof result.data !== "string") return jsonResponse(origin, { code: "BREAK_GLASS_FAILED" }, 403);
      return jsonResponse(origin, { packId: result.data, ...pack });
    }
    const packId = typeof input.packId === "string" ? input.packId : "";
    const result = await admin.rpc("confirm_owner_break_glass_pack", {
      p_owner_user_id: userId, p_owner_session_id: claims.sessionId, p_pack_id: packId,
    });
    if (result.error || result.data !== true) return jsonResponse(origin, { code: "BREAK_GLASS_FAILED" }, 403);
    return jsonResponse(origin, { confirmed: true });
  } catch { return jsonResponse(origin, { code: "BREAK_GLASS_FAILED" }, 400); }
});
