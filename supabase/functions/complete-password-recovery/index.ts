import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { capabilityDigest } from "../_shared/recovery-credentials.ts";
import { screenPassword } from "../_shared/password-screening.ts";

const allowedOrigins = new Set(
  (Deno.env.get("PRINTLAB_ALLOWED_ORIGINS") ?? "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174")
    .split(",").map((value) => value.trim()).filter(Boolean),
);

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "http://127.0.0.1:5173",
    "Access-Control-Allow-Headers": "apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function response(origin: string | null, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST" || (origin && !allowedOrigins.has(origin))) {
    return response(origin, { code: "RECOVERY_FAILED" }, 403);
  }
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return response(origin, { code: "RECOVERY_FAILED" }, 503);

  try {
    const input = await request.json() as { capability?: unknown; password?: unknown };
    const capability = typeof input.capability === "string" ? input.capability : "";
    const password = typeof input.password === "string" ? input.password : "";
    if (!capability || !password) return response(origin, { code: "RECOVERY_FAILED" }, 400);

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const digest = await capabilityDigest(capability);
    const { data: contexts } = await admin.rpc("get_password_recovery_context", {
      p_capability_digest: digest,
    });
    const context = (contexts as {
      recovery_case_id: string;
      target_user_id: string;
      username: string;
      display_name: string;
      contact_email: string | null;
    }[] | null)?.[0];
    if (!context) return response(origin, { code: "RECOVERY_FAILED" }, 401);

    const screening = screenPassword(password, {
      username: context.username,
      displayName: context.display_name,
      contactEmail: context.contact_email,
    });
    if (!screening.accepted) {
      const code = screening.code === "PASSWORD_TOO_SHORT" ? "PASSWORD_TOO_SHORT" : "PASSWORD_REJECTED";
      return response(origin, { code }, 422);
    }

    const { data: claims } = await admin.rpc("claim_password_replacement", {
      p_capability_digest: digest,
    });
    const claim = (claims as { recovery_case_id: string; target_user_id: string }[] | null)?.[0];
    if (!claim || claim.recovery_case_id !== context.recovery_case_id || claim.target_user_id !== context.target_user_id) {
      return response(origin, { code: "RECOVERY_FAILED" }, 401);
    }

    const { error: providerError } = await admin.auth.admin.updateUserById(claim.target_user_id, { password });
    if (providerError) {
      await admin.rpc("fail_password_replacement", {
        p_recovery_case_id: claim.recovery_case_id,
        p_target_user_id: claim.target_user_id,
      });
      return response(origin, { code: "RECOVERY_FAILED", safeReference: claim.recovery_case_id }, 503);
    }
    const { data: completed, error: completionError } = await admin.rpc("complete_password_replacement", {
      p_recovery_case_id: claim.recovery_case_id,
      p_target_user_id: claim.target_user_id,
    });
    if (completionError || completed !== true) {
      return response(origin, { code: "RECOVERY_FAILED", safeReference: claim.recovery_case_id }, 503);
    }
    return response(origin, { completed: true });
  } catch {
    return response(origin, { code: "RECOVERY_FAILED" }, 400);
  }
});
