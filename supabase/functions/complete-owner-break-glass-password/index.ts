import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { screenPassword } from "../_shared/password-screening.ts";
import { capabilityDigest } from "../_shared/recovery-credentials.ts";
import { allowedOrigins, corsHeaders, jsonResponse, recoveryAdmin } from "../_shared/recovery-request.ts";

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST" || (origin && !allowedOrigins.has(origin))) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 403);
  const admin = recoveryAdmin(); if (!admin) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 503);
  try {
    const input = await request.json() as { capability?: unknown; password?: unknown };
    const capability = typeof input.capability === "string" ? input.capability : "";
    const password = typeof input.password === "string" ? input.password : "";
    const digest = await capabilityDigest(capability);
    const inspected = await admin.rpc("inspect_owner_break_glass_password", { p_capability_digest: digest });
    const context = (inspected.data as { normalized_username: string }[] | null)?.[0];
    if (inspected.error || !context) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 400);
    const screened = screenPassword(password, { username: context.normalized_username });
    if (!screened.accepted) return jsonResponse(origin, { code: screened.code === "PASSWORD_TOO_SHORT" ? "PASSWORD_TOO_SHORT" : "PASSWORD_REJECTED" }, 400);
    const claimResult = await admin.rpc("claim_owner_break_glass_password", { p_capability_digest: digest });
    const claim = (claimResult.data as { recovery_case_id: string; target_user_id: string; normalized_username: string }[] | null)?.[0];
    if (claimResult.error || !claim) return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 400);
    const updated = await admin.auth.admin.updateUserById(claim.target_user_id, { password });
    await admin.rpc("mark_owner_break_glass_password_replaced", {
      p_recovery_case_id: claim.recovery_case_id, p_target_user_id: claim.target_user_id, p_succeeded: !updated.error,
    });
    if (updated.error) return jsonResponse(origin, { code: "RECOVERY_FAILED", safeReference: claim.recovery_case_id }, 503);
    return jsonResponse(origin, { completed: true });
  } catch { return jsonResponse(origin, { code: "RECOVERY_FAILED" }, 400); }
});
