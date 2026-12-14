import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { capabilityDigest, generateRecoveryCapability } from "../_shared/recovery-credentials.ts";
import { allowedOrigins, corsHeaders, jsonResponse, recoveryAdmin } from "../_shared/recovery-request.ts";

async function keyedSourceDigest(source: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(source)));
  return `\\x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST" || (origin && !allowedOrigins.has(origin))) return jsonResponse(origin, { code: "RECOVERY_UNAVAILABLE" }, 403);
  const admin = recoveryAdmin(); const sourceKey = Deno.env.get("PRINTLAB_BREAK_GLASS_SOURCE_KEY");
  if (!admin || !sourceKey) return jsonResponse(origin, { code: "RECOVERY_UNAVAILABLE" }, 503);
  try {
    const input = await request.json() as { username?: unknown; packIdentifier?: unknown; recoveryKey?: unknown };
    const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
    const packIdentifier = typeof input.packIdentifier === "string" ? input.packIdentifier.trim().toUpperCase() : "";
    const recoveryKey = typeof input.recoveryKey === "string" ? input.recoveryKey.trim() : "";
    if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(username) || !/^PLS-[A-Z0-9_-]{8,32}$/.test(packIdentifier) || !/^PLS-RK-[A-Za-z0-9_-]{43}$/.test(recoveryKey)) {
      return jsonResponse(origin, { code: "RECOVERY_UNAVAILABLE" }, 400);
    }
    const capability = generateRecoveryCapability();
    const source = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unavailable";
    const result = await admin.rpc("begin_owner_break_glass", {
      p_normalized_username: username, p_pack_identifier: packIdentifier,
      p_verifier_digest: await capabilityDigest(recoveryKey),
      p_source_digest: await keyedSourceDigest(source, sourceKey),
      p_capability_digest: await capabilityDigest(capability),
    });
    const recovery = (result.data as { recovery_case_id: string; target_user_id: string; capability_expires_at: string }[] | null)?.[0];
    if (result.error || !recovery) return jsonResponse(origin, { code: "RECOVERY_UNAVAILABLE" }, 400);
    const factors = await admin.auth.admin.mfa.listFactors({ userId: recovery.target_user_id });
    let cleanupSucceeded = !factors.error;
    for (const factor of factors.data?.factors ?? []) {
      const removal = await admin.auth.admin.mfa.deleteFactor({ userId: recovery.target_user_id, id: factor.id });
      cleanupSucceeded = cleanupSucceeded && !removal.error;
    }
    await admin.rpc("mark_owner_break_glass_provider_cleanup", { p_recovery_case_id: recovery.recovery_case_id, p_succeeded: cleanupSucceeded });
    if (!cleanupSucceeded) return jsonResponse(origin, { code: "RECOVERY_UNAVAILABLE", safeReference: recovery.recovery_case_id }, 503);
    return jsonResponse(origin, { capability, expiresAt: recovery.capability_expires_at });
  } catch { return jsonResponse(origin, { code: "RECOVERY_UNAVAILABLE" }, 400); }
});
