// Read-only preflight for the explicitly approved synthetic Auth tests.
// Credentials remain in memory and are never printed or stored in this repo.
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const projectRef = "wfthuzatvwvcfyszyogu"; // PrintLab Suite Development only.
const cli = "node_modules/supabase/dist/supabase.js";
let raw;
try {
  raw = execFileSync(process.execPath, [cli, "projects", "api-keys", `--remote=${projectRef}`, "--reveal", "--output", "json"], {
    encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
  });
  const keys = JSON.parse(raw);
  const serviceKey = keys.find((key) => key.name === "service_role")?.api_key;
  raw = undefined;
  if (!serviceKey) throw new Error("Development service key is unavailable.");
  const admin = createClient(`https://${projectRef}.supabase.co`, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
  if (error) throw new Error("Development Admin Auth request was rejected.");
  console.log("Development-only Admin Auth preflight passed.");
} catch {
  console.error("Development Admin Auth preflight failed; no credentials were displayed.");
  process.exitCode = 1;
}
