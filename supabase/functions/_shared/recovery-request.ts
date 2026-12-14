import { createClient } from "jsr:@supabase/supabase-js@2";

export const allowedOrigins = new Set(
  (Deno.env.get("PRINTLAB_ALLOWED_ORIGINS") ?? "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174")
    .split(",").map((value) => value.trim()).filter(Boolean),
);

export function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "http://127.0.0.1:5173",
    "Access-Control-Allow-Headers": "apikey, authorization, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    Vary: "Origin",
  };
}

export function jsonResponse(origin: string | null, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

export function bearerToken(request: Request): string | null {
  const value = request.headers.get("Authorization");
  return value?.startsWith("Bearer ") ? value.slice(7) : null;
}

export function sessionClaims(accessToken: string): {
  sessionId: string | null;
  aal: string | null;
} {
  const encoded = accessToken.split(".")[1];
  if (!encoded) return { sessionId: null, aal: null };
  const normalized = encoded.replaceAll("-", "+").replaceAll("_", "/");
  const claims = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="))) as {
    session_id?: string;
    aal?: string;
  };
  return { sessionId: claims.session_id ?? null, aal: claims.aal ?? null };
}

export function recoveryAdmin() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
