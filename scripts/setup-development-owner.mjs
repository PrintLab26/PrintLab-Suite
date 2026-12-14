// Explicitly pinned to fake-data Development. Password is read from stdin only.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { screenPassword } from "../supabase/functions/_shared/password-screening.ts";

const projectRef = "wfthuzatvwvcfyszyogu";
const username = `dev.owner.${randomUUID().slice(0, 8)}`;
const displayName = "TEST ONLY - Development Owner";
const permissions = ["audit.view", "calculator.label_presets_manage", "formulas.approve", "formulas.edit", "inventory.correct", "inventory.history_export", "inventory.notifications_manage", "inventory.offline_review", "inventory.orders_manage", "inventory.products_manage", "inventory.qr_replace", "system.configure", "technical.integrations", "users.manage"];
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
let admin;
let userId;
try {
  const raw = execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "projects", "api-keys", `--remote=${projectRef}`, "--reveal", "--output", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const serviceKey = JSON.parse(raw).find((key) => key.name === "service_role")?.api_key;
  if (!serviceKey) throw new Error("Development administrator credentials unavailable. Sign in to the Supabase CLI and retry.");
  admin = createClient(`https://${projectRef}.supabase.co`, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const existing = await admin.from("user_profiles").select("user_id").eq("normalized_username", username).maybeSingle();
  if (existing.error) throw new Error("Could not check the Development username.");
  if (existing.data) throw new Error("The Development test username already exists. No changes were made.");
  const created = await admin.auth.admin.createUser({ email: `${randomUUID()}@auth.printlab.invalid`, password, email_confirm: true });
  password = undefined;
  if (created.error || !created.data.user) throw new Error("Could not create the Development Auth account.");
  userId = created.data.user.id;
  const profile = await admin.from("user_profiles").insert({ user_id: userId, username, normalized_username: username, display_name: displayName, is_active: false });
  if (profile.error) throw new Error("Could not create the Development profile.");
  const permission = await admin.from("user_permissions").insert(permissions.map((permission_code) => ({ user_id: userId, permission_code })));
  if (permission.error) throw new Error("Could not assign the Development owner permissions.");
  const audit = await admin.rpc("append_security_audit_event", { actor_user_id: null, actor_context: "system", action_code: "account.development_test_created", result_code: "succeeded", target_type: "user", target_reference: userId, safe_metadata: { purpose: "development_owner_setup", permission_count: permissions.length } });
  if (audit.error) throw new Error("Could not record the Development account audit event.");
  const activate = await admin.from("user_profiles").update({ is_active: true }).eq("user_id", userId).select("user_id");
  if (activate.error || activate.data.length !== 1) throw new Error("Could not activate the Development account.");
  console.log(`Development owner account ready. Username: ${username}`);
} catch (error) {
  if (admin && userId) {
    console.error(`Partial synthetic identity: ${username} (${userId})`);
    // Fail closed: leave any partial profile inactive and prevent provider login.
    const disabled = await admin.from("user_profiles").update({ is_active: false }).eq("user_id", userId);
    const removed = await admin.from("user_permissions").delete().eq("user_id", userId);
    const banned = await admin.auth.admin.updateUserById(userId, { ban_duration: "876000h" });
    console.error(disabled.error || removed.error || banned.error ? "Account cleanup could not be confirmed; contact technical support before retrying." : "Partial account disabled and banned; contact technical support before retrying.");
  }
  console.error(error instanceof Error ? error.message : "Development setup failed.");
  process.exitCode = 1;
}
