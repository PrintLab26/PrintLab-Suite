// Disposable Development fixture. Passwords, tokens and TOTP remain in memory.
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ref = "wfthuzatvwvcfyszyogu";
const url = `https://${ref}.supabase.co`;
const keys = JSON.parse(execFileSync(process.execPath, [
  "node_modules/supabase/dist/supabase.js", "projects", "api-keys",
  `--remote=${ref}`, "--reveal", "--output", "json",
], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const serviceKey = keys.find((key) => key.name === "service_role")?.api_key;
const publicKey = keys.find((key) => key.name === "anon")?.api_key;
if (!serviceKey || !publicKey) throw new Error("Development keys unavailable");
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, serviceKey, options);
const client = createClient(url, publicKey, options);
const suffix = randomUUID().slice(0, 8);
const username = `fake.onsite.${suffix}`;
const password = `Synthetic ${randomBytes(24).toString("hex")}!`;
let userId;
let stage = "fixture";
function check(value, message) { if (!value) throw new Error(message); }
function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.toUpperCase().replace(/=+$/, "")) bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((part) => parseInt(part, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac("sha1", key).update(counter).digest(); const offset = digest[19] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, "0");
}
try {
  const created = await admin.auth.admin.createUser({ email: `${username}@example.com`, password, email_confirm: true });
  check(!created.error && created.data.user, "Auth fixture creation failed");
  userId = created.data.user.id;
  check(!(await admin.from("user_profiles").insert({ user_id: userId, username, normalized_username: username })).error, "Profile fixture creation failed");
  check(!(await admin.from("user_permissions").insert({ user_id: userId, permission_code: "users.manage" })).error, "Permission fixture setup failed");
  if (process.env.PRINTLAB_STEPUP_BROWSER_TEST === "1") {
    stage = "real browser step-up";
    const output = execFileSync("C:/Users/Printlab/.agents/runtimes/webapp-testing/Scripts/python.exe",
      ["scripts/test-development-protected-step-up-browser.py"],
      { input: JSON.stringify({ username, password }), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
    console.log(output.trim());
    const browserFactors = await admin.auth.admin.mfa.listFactors({ userId });
    check(!browserFactors.error, "Browser factor cleanup could not list factors");
    for (const factor of browserFactors.data.factors) {
      check(!(await admin.auth.admin.mfa.deleteFactor({ userId, id: factor.id })).error, "Browser factor cleanup failed");
    }
  }
  stage = "spoofed onsite login";
  const response = await fetch(`${url}/functions/v1/username-login`, {
    method: "POST", headers: { apikey: publicKey, "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, accessMode: "named_onsite" }),
  });
  const login = await response.json();
  check(response.ok && login.requiresMfa === false && login.accessToken && login.refreshToken, "Password-only login was denied or requested MFA");
  check(!(await client.auth.setSession({ access_token: login.accessToken, refresh_token: login.refreshToken })).error, "Session setup failed");
  const sessionId = JSON.parse(Buffer.from(login.accessToken.split(".")[1], "base64url").toString()).session_id;
  const context = await admin.from("session_access_contexts").select("access_mode").eq("session_id", sessionId).single();
  check(!context.error && context.data.access_mode === "named_remote", "Caller-controlled mode was stored");
  // Simulate a legacy session recorded as onsite before the fix.
  check(!(await admin.from("session_access_contexts").update({ access_mode: "named_onsite" }).eq("session_id", sessionId)).error, "Legacy fixture setup failed");
  stage = "ordinary AAL1 access and protected denial";
  const ordinary = await client.from("user_profiles").select("user_id").eq("user_id", userId);
  check(!ordinary.error && ordinary.data.length === 1, "AAL1 ordinary profile access failed");
  const access = await client.rpc("get_my_access_context");
  check(!access.error && access.data?.[0]?.requires_mfa === false, "Password-only session incorrectly required MFA");
  const denied = await client.rpc("has_current_permission", { requested_permission: "users.manage" });
  check(!denied.error && denied.data === false, "AAL1 protected permission succeeded");
  const enrolled = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: `synthetic-${suffix}` });
  check(!enrolled.error, "AAL1 enrollment failed");
  const verified = await client.auth.mfa.challengeAndVerify({ factorId: enrolled.data.id, code: totp(enrolled.data.totp.secret) });
  check(!verified.error, "TOTP verification failed");
  const allowed = await client.from("user_profiles").select("user_id").eq("user_id", userId);
  check(!allowed.error && allowed.data.length === 1, "Verified AAL2 session could not access its profile");
  const protectedAccess = await client.rpc("has_current_permission", { requested_permission: "users.manage" });
  check(!protectedAccess.error && protectedAccess.data === true, "AAL2 protected permission failed");
  console.log(JSON.stringify({ result: "passed", project: "PrintLab Suite Development", fixture: userId, checks: ["password-login", "server-mode", "aal1-ordinary", "aal1-protected-denial", "mfa-enrollment", "aal2-protected"] }));
} catch (error) {
  console.error(JSON.stringify({ result: "failed", stage, message: error instanceof Error ? error.message : "unknown", fixture: userId ?? null }));
  process.exitCode = 1;
} finally {
  if (userId) {
    const factors = await admin.auth.admin.mfa.listFactors({ userId });
    for (const factor of factors.data?.factors ?? []) await admin.auth.admin.mfa.deleteFactor({ userId, id: factor.id });
    await client.auth.signOut({ scope: "global" });
    await admin.from("user_permissions").delete().eq("user_id", userId);
    await admin.from("user_profiles").update({ is_active: false }).eq("user_id", userId);
    await admin.auth.admin.updateUserById(userId, { password: randomBytes(32).toString("hex"), ban_duration: "876000h" });
  }
}
