// Fake-data Development only; remove any identity created unexpectedly.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const ref = "wfthuzatvwvcfyszyogu";
const values = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter(line => /^[A-Z_]+=/.test(line)).map(line => { const at = line.indexOf("="); return [line.slice(0, at), line.slice(at + 1).trim().replace(/^["']|["']$/g, "")]; }));
if (values.VITE_SUPABASE_URL !== `https://${ref}.supabase.co`) throw new Error("Expected fake-data Development only");
const keys = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "projects", "api-keys", `--remote=${ref}`, "--reveal", "--output", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const key = keys.find(item => item.name === "service_role")?.api_key;
if (!key) throw new Error("Development administrator key unavailable");
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(values.VITE_SUPABASE_URL, key, options);
const client = createClient(values.VITE_SUPABASE_URL, values.VITE_SUPABASE_PUBLISHABLE_KEY, options);
let unexpectedId;
try {
  const settings = await fetch(`${values.VITE_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: values.VITE_SUPABASE_PUBLISHABLE_KEY } });
  const config = await settings.json();
  if (!settings.ok || config.disable_signup !== true || config.external?.anonymous_users !== false) throw new Error("Expected closed signup and disabled anonymous sign-in");
  const result = await client.auth.signInAnonymously();
  unexpectedId = result.data?.user?.id ?? result.data?.session?.user?.id;
  if (unexpectedId || result.data?.session) throw new Error("Anonymous sign-in unexpectedly succeeded");
  if (!["anonymous_provider_disabled", "signup_disabled"].includes(result.error?.code)) throw new Error(`Unexpected denial: ${result.error?.code ?? "no error code"}`);
  console.log(`PASS: anonymous sign-in denied (${result.error.code}); public signup and anonymous sign-in configured disabled`);
} catch (error) {
  console.error(`FAIL: ${error instanceof Error ? error.message : "unknown error"}`);
  process.exitCode = 1;
} finally {
  if (unexpectedId) {
    const signOut = await client.auth.signOut({ scope: "global" });
    const removal = await admin.auth.admin.deleteUser(unexpectedId);
    const verified = await admin.auth.admin.getUserById(unexpectedId);
    if (signOut.error || removal.error || verified.error?.status !== 404) {
      console.error(`CLEANUP FAILED for unexpected synthetic identity ${unexpectedId}`);
      process.exitCode = 1;
    } else console.log("Unexpected synthetic identity removed and session revoked");
  }
}
