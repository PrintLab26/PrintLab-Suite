import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { generateTemporaryPassword } from "../_shared/recovery-credentials.ts";

const allowedOrigins = new Set(
  (Deno.env.get("PRINTLAB_ALLOWED_ORIGINS") ?? "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174")
    .split(",").map((value) => value.trim()).filter(Boolean),
);

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "http://127.0.0.1:5173",
    "Access-Control-Allow-Headers": "apikey, authorization, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function jsonResponse(origin: string | null, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

function bearerToken(request: Request): string | null {
  const value = request.headers.get("Authorization");
  return value?.startsWith("Bearer ") ? value.slice(7) : null;
}

function sessionClaims(accessToken: string): { sessionId: string | null; aal: string | null } {
  const encoded = accessToken.split(".")[1];
  if (!encoded) return { sessionId: null, aal: null };
  const normalized = encoded.replaceAll("-", "+").replaceAll("_", "/");
  const claims = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="))) as {
    session_id?: string;
    aal?: string;
  };
  return { sessionId: claims.session_id ?? null, aal: claims.aal ?? null };
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST" || (origin && !allowedOrigins.has(origin))) {
    return jsonResponse(origin, { code: "PASSWORD_RESET_FAILED" }, 403);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const token = bearerToken(request);
  if (!supabaseUrl || !serviceRoleKey || !token) {
    return jsonResponse(origin, { code: "PASSWORD_RESET_FAILED" }, 401);
  }

  try {
    const input = await request.json() as { userReference?: unknown; verificationMethod?: unknown };
    const userReference = typeof input.userReference === "string" ? input.userReference : "";
    const verificationMethod = input.verificationMethod === "in_person" || input.verificationMethod === "known_phone"
      ? input.verificationMethod
      : null;
    const claims = sessionClaims(token);
    if (!userReference || !verificationMethod || !claims.sessionId || claims.aal !== "aal2") {
      return jsonResponse(origin, { code: "PASSWORD_RESET_FAILED" }, 403);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data: identity, error: identityError } = await admin.auth.getUser(token);
    const actorUserId = identity.user?.id;
    if (identityError || !actorUserId) return jsonResponse(origin, { code: "PASSWORD_RESET_FAILED" }, 401);

    const { data: started, error: startError } = await admin.rpc("begin_password_reset", {
      p_actor_user_id: actorUserId,
      p_actor_session_id: claims.sessionId,
      p_target_user_id: userReference,
      p_verification_method: verificationMethod,
    });
    const reset = (started as { recovery_case_id: string; expires_at: string }[] | null)?.[0];
    if (startError || !reset) return jsonResponse(origin, { code: "PASSWORD_RESET_FAILED" }, 403);

    const temporaryPassword = generateTemporaryPassword();
    const { error: providerError } = await admin.auth.admin.updateUserById(userReference, {
      password: temporaryPassword,
    });
    if (providerError) {
      await admin.rpc("mark_password_reset_provider_cleanup", {
        p_recovery_case_id: reset.recovery_case_id,
        p_actor_user_id: actorUserId,
      });
      return jsonResponse(origin, { code: "PASSWORD_RESET_FAILED", safeReference: reset.recovery_case_id }, 503);
    }

    return jsonResponse(origin, {
      temporaryPassword,
      expiresAt: reset.expires_at,
    });
  } catch {
    return jsonResponse(origin, { code: "PASSWORD_RESET_FAILED" }, 400);
  }
});
