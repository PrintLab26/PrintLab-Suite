// Fake Development only. No protected permissions or cleanup; password stays in memory.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { screenPassword } from "../supabase/functions/_shared/password-screening.ts";

const ref = "wfthuzatvwvcfyszyogu";
const username = `test.phone.${randomUUID().slice(0, 8)}`;
const displayName = "TEST ONLY - phone QR preview";
let input = "";
for await (const chunk of process.stdin) input += chunk;
let password;
try {
  const data = JSON.parse(input);
  password = data.password;
  if (typeof password !== "string" || password !== data.confirmation) throw new Error("Passwords do not match.");
  if (!screenPassword(password, { username, displayName }).accepted) throw new Error("Password does not pass the project's password screen.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Invalid password input.");
  process.exit(1);
}
input = "";
let stage = "Development credentials";
try {
  const raw = execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "projects", "api-keys", `--remote=${ref}`, "--reveal", "--output", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const serviceKey = JSON.parse(raw).find((key) => key.name === "service_role")?.api_key;
  if (!serviceKey) throw new Error("Development administrator credentials unavailable.");
  const admin = createClient(`https://${ref}.supabase.co`, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  stage = "synthetic identity";
  const created = await admin.auth.admin.createUser({ email: `${randomUUID()}@auth.printlab.invalid`, password, email_confirm: true });
  password = undefined;
  if (created.error || !created.data.user) throw new Error("Could not create the Development test identity.");
  const userId = created.data.user.id;
  console.log(`Retained synthetic account: ${username}`);
  stage = "inactive profile";
  const profile = await admin.from("user_profiles").insert({ user_id: userId, username, normalized_username: username, display_name: displayName, is_active: false });
  if (profile.error) throw new Error("Could not create the inactive test profile.");
  stage = "audit";
  const audit = await admin.rpc("append_security_audit_event", { actor_user_id: null, actor_context: "system", action_code: "account.development_test_created", result_code: "succeeded", target_type: "user", target_reference: userId, safe_metadata: { purpose: "phone_qr_preview", protected_permissions: false } });
  if (audit.error) throw new Error("Could not record the test account audit.");
  stage = "activation";
  const activate = await admin.from("user_profiles").update({ is_active: true }).eq("user_id", userId).select("user_id");
  if (activate.error || activate.data.length !== 1) throw new Error("Could not activate the test profile.");
  console.log(`Phone test account ready. Username: ${username}`);
} catch (error) {
  console.error(`Setup failed at ${stage}: ${error instanceof Error ? error.message : "unknown failure"} Ask for help before retrying; any partial test records remain.`);
  process.exitCode = 1;
}
