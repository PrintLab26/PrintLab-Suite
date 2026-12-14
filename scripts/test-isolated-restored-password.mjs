// Exercise the restored managed-account and password recovery functions without cleanup.
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ref = "fobffznfdhijvjuoxmde";
const url = `https://${ref}.supabase.co`;
const keys = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "projects", "api-keys", `--remote=${ref}`, "--reveal", "--output", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const serviceKey = keys.find((key) => key.name === "service_role")?.api_key;
const publicKey = keys.find((key) => key.name === "anon")?.api_key;
if (!serviceKey || !publicKey) throw new Error("Test keys unavailable");
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, serviceKey, options);
function check(value, message) { if (!value) throw new Error(message); }
function code(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.toUpperCase().replace(/=+$/, "")) bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const bytes = Buffer.from(bits.match(/.{8}/g).map((value) => parseInt(value, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac("sha1", bytes).update(counter).digest();
  return String((hash.readUInt32BE(hash[19] & 15) & 0x7fffffff) % 1000000).padStart(6, "0");
}
async function request(name, body, token) {
  const response = await fetch(`${url}/functions/v1/${name}`, { method: "POST", headers: { apikey: publicKey, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}
const password = () => `Synthetic ${randomBytes(24).toString("hex")}!`;
let stage = "fixture setup";
try {
  const suffix = randomUUID().slice(0, 8);
  const managerName = `fake.restore.password.manager.${suffix}`;
  const targetName = `fake.restore.password.user.${suffix}`;
  const managerPassword = password();
  const created = await admin.auth.admin.createUser({ email: `${managerName}@example.invalid`, password: managerPassword, email_confirm: true });
  check(!created.error && created.data.user, "Manager creation failed");
  const managerId = created.data.user.id;
  console.log(`Retained synthetic fixtures: ${managerName}, ${targetName}`);
  const profile = await admin.from("user_profiles").insert({ user_id: managerId, username: managerName, normalized_username: managerName, display_name: "TEST ONLY restore password manager" });
  check(!profile.error, "Manager profile failed");
  const permission = await admin.from("user_permissions").insert({ user_id: managerId, permission_code: "users.manage", granted_by: managerId });
  check(!permission.error, "Manager permission failed");
  const login = await request("username-login", { username: managerName, password: managerPassword, accessMode: "named_remote" });
  check(login.status === 200 && login.body.accessToken, "Manager login failed");
  const client = createClient(url, publicKey, options);
  const session = await client.auth.setSession({ access_token: login.body.accessToken, refresh_token: login.body.refreshToken });
  check(!session.error, "Manager session failed");
  const factor = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: `TEST ONLY ${suffix}` });
  check(!factor.error, "Manager enrollment failed");
  const verified = await client.auth.mfa.challengeAndVerify({ factorId: factor.data.id, code: code(factor.data.totp.secret) });
  check(!verified.error, "Manager MFA failed");
  const token = (await client.auth.getSession()).data.session?.access_token;
  stage = "managed account creation";
  const targetPassword = password();
  const target = await request("create-managed-user", { username: targetName, displayName: "TEST ONLY restored password recovery", contactEmail: "", password: targetPassword, permissionCodes: [] }, token);
  check(target.status === 201, `Managed account creation failed (${target.status})`);
  const profileResult = await admin.from("user_profiles").select("user_id").eq("normalized_username", targetName).single();
  check(!profileResult.error && profileResult.data?.user_id, "Created profile unavailable");
  const targetId = profileResult.data.user_id;
  stage = "password reset";
  const denied = await request("start-password-reset", { userReference: targetId, verificationMethod: "in_person" }, login.body.accessToken);
  check(denied.status !== 200, "AAL1 reset was accepted");
  const reset = await request("start-password-reset", { userReference: targetId, verificationMethod: "in_person" }, token);
  check(reset.status === 200 && reset.body.temporaryPassword, `Password reset start failed (${reset.status})`);
  const recovery = await request("username-login", { username: targetName, password: reset.body.temporaryPassword, accessMode: "named_remote" });
  check(recovery.status === 200 && recovery.body.recoveryCapability, "Recovery login failed");
  const weak = await request("complete-password-recovery", { capability: recovery.body.recoveryCapability, password: "short" });
  check(weak.status === 422, "Weak password was accepted");
  const replacement = password();
  const complete = await request("complete-password-recovery", { capability: recovery.body.recoveryCapability, password: replacement });
  check(complete.status === 200 && complete.body.completed, `Password recovery completion failed (${complete.status})`);
  const replay = await request("complete-password-recovery", { capability: recovery.body.recoveryCapability, password: password() });
  check(replay.status !== 200, "Recovery capability replay accepted");
  const fresh = await request("username-login", { username: targetName, password: replacement, accessMode: "named_remote" });
  check(fresh.status === 200 && fresh.body.accessToken && !fresh.body.recoveryCapability, "Replacement password sign-in failed");
  console.log("Managed account creation, AAL1 denial, password recovery, weak-password denial and replay protection passed");
} catch (error) {
  console.error(`FAIL at ${stage}: ${error instanceof Error ? error.message : "unknown failure"}`);
  process.exitCode = 1;
}
