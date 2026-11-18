import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { screenPassword } from "../_shared/password-screening.ts";

const allowedOrigins = new Set(
  (Deno.env.get("PRINTLAB_ALLOWED_ORIGINS") ?? "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

function corsHeaders(origin: string | null) {
  const allowedOrigin = origin && allowedOrigins.has(origin) ? origin : "http://127.0.0.1:5173";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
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

function publishableKey() {
  const direct = Deno.env.get("SUPABASE_ANON_KEY");
  if (direct) return direct;
  const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}") as Record<string, string>;
  return keys.default;
}

function bearerToken(request: Request): string | null {
  const authorization = request.headers.get("Authorization");
  return authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST") return jsonResponse(origin, { code: "MANAGEMENT_OPERATION_FAILED" }, 405);
  if (origin && !allowedOrigins.has(origin)) return jsonResponse(origin, { code: "MANAGEMENT_OPERATION_FAILED" }, 403);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey = publishableKey();
  const token = bearerToken(request);
  if (!supabaseUrl || !serviceRoleKey || !publicKey || !token) {
    return jsonResponse(origin, { code: "MANAGEMENT_OPERATION_FAILED" }, 401);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const caller = createClient(supabaseUrl, publicKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data: callerIdentity, error: callerError } = await admin.auth.getUser(token);
  const actorUserId = callerIdentity.user?.id;
  if (callerError || !actorUserId) {
    return jsonResponse(origin, { code: "MANAGEMENT_OPERATION_FAILED" }, 401);
  }

  const { data: mayManage, error: permissionError } = await caller.rpc("has_current_permission", {
    requested_permission: "users.manage",
  });
  if (permissionError || mayManage !== true) {
    return jsonResponse(origin, { code: "MANAGEMENT_OPERATION_FAILED" }, 403);
  }

  let input: {
    username?: unknown;
    displayName?: unknown;
    contactEmail?: unknown;
    password?: unknown;
    permissionCodes?: unknown;
  };
  try {
    input = await request.json();
  } catch {
    return jsonResponse(origin, { code: "INVALID_USER_DETAILS" }, 400);
  }

  const username = typeof input.username === "string" ? input.username.trim() : "";
  const normalizedUsername = username.toLowerCase();
  const displayName = typeof input.displayName === "string" ? input.displayName.trim() : "";
  const contactEmail = typeof input.contactEmail === "string" ? input.contactEmail.trim() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const permissionCodes = Array.isArray(input.permissionCodes)
    ? input.permissionCodes.filter((value): value is string => typeof value === "string")
    : [];

  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(normalizedUsername) || !displayName || !password) {
    return jsonResponse(origin, { code: "INVALID_USER_DETAILS" }, 400);
  }

  const screening = screenPassword(password, { username, displayName, contactEmail });
  if (!screening.accepted) {
    await admin.rpc("append_security_audit_event", {
      actor_user_id: actorUserId,
      actor_context: "named_user",
      action_code: "account.create_rejected",
      result_code: "denied",
      target_type: "username",
      target_reference: normalizedUsername,
      safe_metadata: { reason: screening.code },
    });
    const code = screening.code === "PASSWORD_TOO_SHORT" ? "PASSWORD_TOO_SHORT" : "PASSWORD_REJECTED";
    return jsonResponse(origin, { code }, 422);
  }

  const internalEmail = `${crypto.randomUUID()}@auth.printlab.invalid`;
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: internalEmail,
    password,
    email_confirm: true,
  });
  if (createError || !created.user) {
    return jsonResponse(origin, { code: "MANAGEMENT_OPERATION_FAILED" }, 503);
  }

  const { error: profileError } = await caller.rpc("complete_managed_user_creation", {
    target_user_id: created.user.id,
    requested_username: username,
    requested_display_name: displayName,
    requested_contact_email: contactEmail,
    requested_permission_codes: permissionCodes,
  });

  if (profileError) {
    const { error: cleanupError } = await admin.auth.admin.deleteUser(created.user.id);
    await admin.rpc("append_security_audit_event", {
      actor_user_id: actorUserId,
      actor_context: "named_user",
      action_code: "account.create_failed",
      result_code: "failed",
      target_type: "username",
      target_reference: normalizedUsername,
      safe_metadata: {
        reason: profileError.message.includes("PRINTLAB_USERNAME_UNAVAILABLE")
          ? "username_unavailable"
          : "profile_creation_failed",
        auth_cleanup_succeeded: !cleanupError,
      },
    });
    const code = profileError.message.includes("PRINTLAB_USERNAME_UNAVAILABLE")
      ? "USERNAME_UNAVAILABLE"
      : "MANAGEMENT_OPERATION_FAILED";
    return jsonResponse(origin, { code }, code === "USERNAME_UNAVAILABLE" ? 409 : 503);
  }

  return jsonResponse(origin, { userReference: created.user.id }, 201);
});
