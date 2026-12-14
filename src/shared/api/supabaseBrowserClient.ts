import { createClient } from "@supabase/supabase-js";

function browserConfiguration() {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!url || !publishableKey) {
    throw new Error("PrintLab Suite development access is not configured.");
  }
  return { url, publishableKey };
}

function createBrowserClient() {
  const { url, publishableKey } = browserConfiguration();
  return createClient(url, publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
}

export type SupabaseBrowserClient = ReturnType<typeof createBrowserClient>;

let sharedClient: SupabaseBrowserClient | null = null;

export function getSupabaseBrowserClient(): SupabaseBrowserClient {
  sharedClient ??= createBrowserClient();
  return sharedClient;
}

export function getSupabaseBrowserConfiguration() {
  return browserConfiguration();
}
