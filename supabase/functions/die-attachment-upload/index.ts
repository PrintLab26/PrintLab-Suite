import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { checkDieAttachment, DIE_ATTACHMENT_MAX_BYTES, dieAttachmentPath, isUuid, sha256Hex } from "../_shared/die-attachment-check.ts";

// Die attachment upload (D-184, D-200). Checks the caller's dies.designs_edit
// permission, the file name, extension, signature bytes and 20 MB limit, then
// stores the file in the private die-attachments bucket at
// '<die id>/<operation id>.<extension>' and registers it with the caller's own
// session, so the database applies the same permission, die and object checks.
// A retry with the same operation id reuses the stored object and registers it
// once. Nothing else is accepted and nothing is ever made public.

const BUCKET = "die-attachments";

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
    "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function jsonResponse(origin: string | null, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(origin), "Content-Type": "application/json" } });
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

/** Maps a database error to the response the Suite adapter understands. */
function registerFailure(error: { code?: string; message?: string }): { code: string; status: number } {
  const message = error.message ?? "";
  if (error.code === "42501" || message.includes("PRINTLAB_PERMISSION_DENIED")) return { code: "PERMISSION_DENIED", status: 403 };
  if (message.includes("PRINTLAB_OPERATION_CONFLICT")) return { code: "CONFLICT", status: 409 };
  if (message.includes("PRINTLAB_INVALID_DIE")) return { code: "INVALID_DIE", status: 422 };
  if (message.includes("PRINTLAB_INVALID_FILE")) return { code: "INVALID_FILE", status: 422 };
  return { code: "FAILED", status: 500 };
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST") return jsonResponse(origin, { code: "FAILED" }, 405);
  if (origin && !allowedOrigins.has(origin)) return jsonResponse(origin, { code: "FAILED" }, 403);
  // Refuse obviously oversized bodies before reading them (multipart adds a little overhead).
  const declaredLength = Number(request.headers.get("Content-Length") ?? "0");
  if (declaredLength > DIE_ATTACHMENT_MAX_BYTES + 64 * 1024) return jsonResponse(origin, { code: "TOO_LARGE" }, 413);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey = publishableKey();
  const token = bearerToken(request);
  if (!supabaseUrl || !serviceRoleKey || !publicKey || !token) return jsonResponse(origin, { code: "PERMISSION_DENIED" }, 401);

  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const admin = createClient(supabaseUrl, serviceRoleKey, options);
  const caller = createClient(supabaseUrl, publicKey, { ...options, global: { headers: { Authorization: `Bearer ${token}` } } });

  const { data: identity, error: identityError } = await admin.auth.getUser(token);
  if (identityError || !identity.user?.id) return jsonResponse(origin, { code: "PERMISSION_DENIED" }, 401);
  const { data: mayEdit, error: permissionError } = await caller.rpc("has_current_permission", { requested_permission: "dies.designs_edit" });
  if (permissionError || mayEdit !== true) return jsonResponse(origin, { code: "PERMISSION_DENIED" }, 403);

  let form: FormData;
  try { form = await request.formData(); } catch { return jsonResponse(origin, { code: "INVALID_FILE" }, 400); }
  const file = form.get("file");
  const dieId = form.get("dieId");
  const operationId = form.get("operationId");
  const logicalName = form.get("logicalName");
  if (!(file instanceof File) || !isUuid(dieId) || !isUuid(operationId) || typeof logicalName !== "string") {
    return jsonResponse(origin, { code: "INVALID_FILE" }, 400);
  }
  if (file.size > DIE_ATTACHMENT_MAX_BYTES) return jsonResponse(origin, { code: "TOO_LARGE" }, 413);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = checkDieAttachment({ fileName: file.name, logicalName, size: file.size, bytes });
  if (!checked.ok) return jsonResponse(origin, { code: checked.code }, checked.code === "TOO_LARGE" ? 413 : 422);

  const path = dieAttachmentPath(dieId.toLowerCase(), operationId.toLowerCase(), checked.extension);
  const sha256 = await sha256Hex(bytes);
  const storage = admin.storage.from(BUCKET);
  const { error: uploadError } = await storage.upload(path, bytes, { contentType: checked.mimeType, upsert: false });
  // An existing object at this path means an earlier attempt with the same
  // operation id stored it; register it instead of storing a second copy.
  const alreadyStored = uploadError !== null && /exist|duplicate/i.test(uploadError.message);
  if (uploadError && !alreadyStored) return jsonResponse(origin, { code: "FAILED" }, 500);

  const { data: attachmentId, error: registerError } = await caller.rpc("register_die_attachment", {
    p_operation_id: operationId, p_die_id: dieId, p_logical_name: checked.logicalName, p_file_name: checked.fileName,
    p_storage_path: path, p_mime_type: checked.mimeType, p_size_bytes: bytes.length, p_sha256: sha256,
  });
  if (registerError) {
    // Remove only what this request stored, so nothing unregistered is left behind.
    if (!alreadyStored) await storage.remove([path]);
    const failure = registerFailure(registerError);
    return jsonResponse(origin, { code: failure.code }, failure.status);
  }
  return jsonResponse(origin, { attachmentId });
});
