// Explicitly authorized fake-Development account-creation test. Credentials remain in memory.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ref = "wfthuzatvwvcfyszyogu";
const values = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter(line => /^[A-Z_]+=/.test(line)).map(line => { const at = line.indexOf("="); return [line.slice(0, at), line.slice(at + 1).trim().replace(/^["']|["']$/g, "")]; }));
if (values.VITE_SUPABASE_URL !== `https://${ref}.supabase.co`) throw new Error("Expected fake-data Development only");
const keys = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "projects", "api-keys", `--remote=${ref}`, "--reveal", "--output", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const key = keys.find(item => item.name === "service_role")?.api_key;
if (!key) throw new Error("Development administrator key unavailable");
const admin = createClient(values.VITE_SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const manager = createClient(values.VITE_SUPABASE_URL, values.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const target = createClient(values.VITE_SUPABASE_URL, values.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const suffix = randomUUID().slice(0, 8);
const managerName = `test.signup.manager.${suffix}`;
const targetName = `test.signup.created.${suffix}`;
const managerPassword = `Synthetic ${randomBytes(24).toString("hex")}!`;
const targetPassword = `Synthetic ${randomBytes(24).toString("hex")}!`;
const ids = [];
let stage = "setup";
function check(value, message) { if (!value) throw new Error(message); }
function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.toUpperCase().replace(/=+$/, "")) bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const keyBytes = Buffer.from(bits.match(/.{8}/g).map(part => parseInt(part, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac("sha1", keyBytes).update(counter).digest(); const offset = digest[19] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, "0");
}
async function login(username, password) {
  const response = await fetch(`${values.VITE_SUPABASE_URL}/functions/v1/username-login`, { method: "POST", headers: { apikey: values.VITE_SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ username, password, accessMode: "named_remote" }) });
  const tokens = await response.json(); check(response.ok && tokens.accessToken && tokens.refreshToken, "Synthetic sign-in failed"); return tokens;
}
try {
  const settings = await fetch(`${values.VITE_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: values.VITE_SUPABASE_PUBLISHABLE_KEY } });
  check(settings.ok && (await settings.json()).disable_signup === true, "Public signup is not confirmed disabled");
  stage = "public signup denial";
  const anonymous = createClient(values.VITE_SUPABASE_URL, values.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const denied = await anonymous.auth.signUp({ email: `test-only-${suffix}@example.invalid`, password: targetPassword });
  if (denied.data.user) {
    const cleanup = await admin.auth.admin.deleteUser(denied.data.user.id);
    check(!cleanup.error, "Unexpected signup created a user and cleanup failed");
    throw new Error("Public signup unexpectedly created an account");
  }
  check(denied.error?.code === "signup_disabled", "Public signup did not return the disabled result");
  stage = "synthetic manager setup";
  const created = await admin.auth.admin.createUser({ email: `${managerName}@example.invalid`, password: managerPassword, email_confirm: true });
  check(!created.error && created.data.user, "Synthetic manager creation failed"); ids.push(created.data.user.id);
  check(!(await admin.from("user_profiles").insert({ user_id: ids[0], username: managerName, normalized_username: managerName, display_name: "TEST ONLY - signup manager" })).error, "Synthetic manager profile failed");
  check(!(await admin.from("user_permissions").insert({ user_id: ids[0], permission_code: "users.manage" })).error, "Synthetic manager permission failed");
  const tokens = await login(managerName, managerPassword);
  check(!(await manager.auth.setSession({ access_token: tokens.accessToken, refresh_token: tokens.refreshToken })).error, "Manager session failed");
  const factor = await manager.auth.mfa.enroll({ factorType: "totp", friendlyName: "TEST ONLY signup manager" }); check(!factor.error, "Manager MFA enrollment failed");
  check(!(await manager.auth.mfa.challengeAndVerify({ factorId: factor.data.id, code: totp(factor.data.totp.secret) })).error, "Manager MFA verification failed");
  const session = await manager.auth.getSession(); check(!session.error && session.data.session, "Manager session unavailable");
  stage = "owner-managed creation";
  const response = await fetch(`${values.VITE_SUPABASE_URL}/functions/v1/create-managed-user`, { method: "POST", headers: { apikey: values.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${session.data.session.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ username: targetName, displayName: "TEST ONLY - owner-created account", contactEmail: "", password: targetPassword, permissionCodes: [] }) });
  const result = await response.json();
  if (result.userReference) ids.push(result.userReference);
  check(response.status === 201 && result.userReference, "Owner-managed account creation failed");
  const profile = await admin.from("user_profiles").select("user_id,is_active").eq("normalized_username", targetName).single();
  check(!profile.error && profile.data.user_id === result.userReference && profile.data.is_active, "Created profile was not active");
  const audit = await admin.from("security_audit_events").select("id").eq("actor_user_id", ids[0]).eq("action_code", "account.created").eq("target_reference", result.userReference);
  check(!audit.error && audit.data.length === 1, "Account creation audit was not recorded");
  const targetTokens = await login(targetName, targetPassword);
  check(!(await target.auth.setSession({ access_token: targetTokens.accessToken, refresh_token: targetTokens.refreshToken })).error, "Created-account session failed");
  console.log("PASS: public signup disabled; MFA manager created and signed in a synthetic account with matching audit");
} catch (error) {
  console.error(`FAIL at ${stage}: ${error instanceof Error ? error.message : "unknown error"}`); process.exitCode = 1;
} finally {
  const found = await admin.from("user_profiles").select("user_id").in("normalized_username", [managerName, targetName]);
  if (found.error) { console.error("CLEANUP FAILED: synthetic profile lookup"); process.exitCode = 1; }
  for (const row of found.data ?? []) if (!ids.includes(row.user_id)) ids.push(row.user_id);
  const failures = [];
  for (const id of ids) {
    const factors = await admin.auth.admin.mfa.listFactors({ userId: id });
    if (factors.error) failures.push("factor listing");
    for (const factor of factors.data?.factors ?? []) if ((await admin.auth.admin.mfa.deleteFactor({ userId: id, id: factor.id })).error) failures.push("factor removal");
    if ((await admin.from("user_permissions").delete().eq("user_id", id)).error) failures.push("permission removal");
    if ((await admin.from("user_profiles").update({ is_active: false }).eq("user_id", id)).error) failures.push("profile deactivation");
    if ((await admin.auth.admin.updateUserById(id, { password: randomBytes(32).toString("hex"), ban_duration: "876000h" })).error) failures.push("account ban");
  }
  if ((await manager.auth.signOut({ scope: "global" })).error) failures.push("manager session sign-out");
  if ((await target.auth.signOut({ scope: "global" })).error) failures.push("created-account session sign-out");
  if (failures.length) { console.error(`CLEANUP FAILED: ${failures.join(", ")}; fixture suffix ${suffix}`); process.exitCode = 1; }
  else console.log(`Synthetic accounts disabled and banned: ${suffix}`);
}
