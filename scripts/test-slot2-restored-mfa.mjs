// Synthetic development-only recovery tests. No credential is printed or persisted.
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ref = "odrbsxryocpyuolrrejs";
const url = `https://${ref}.supabase.co`;
const keys = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "projects", "api-keys", `--remote=${ref}`, "--reveal", "--output", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const serviceKey = keys.find((key) => key.name === "service_role")?.api_key;
const publicKey = keys.find((key) => key.name === "anon")?.api_key;
if (!serviceKey || !publicKey) throw new Error("Development test keys are unavailable");
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, serviceKey, options);
const fixtures = [];
let stage = "initialization";
function check(ok, message) { if (!ok) throw new Error(message); }
function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.toUpperCase().replace(/=+$/, "")) bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const bytes = Buffer.from(bits.match(/.{8}/g).map((v) => parseInt(v, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", bytes).update(counter).digest(); const offset = h[19] & 15;
  return String((h.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, "0");
}
async function request(name, body, token) {
  const response = await fetch(`${url}/functions/v1/${name}`, { method: "POST", headers: { apikey: publicKey, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}
async function makeUser(label) {
  const suffix = randomUUID().slice(0, 8); const username = `fake.${label}.${suffix}`;
  const password = `Fake test ${randomBytes(24).toString("hex")}!`;
  const email = `${username}@example.invalid`; // Synthetic identity; no email is sent.
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  check(!created.error && created.data.user, `Auth fixture creation failed: ${label} (${created.error?.code ?? "unknown"})`);
  const fixture = { id: created.data.user.id, username, password, email, client: createClient(url, publicKey, options) };
  fixtures.push(fixture);
  const profile = await admin.from("user_profiles").insert({ user_id: fixture.id, username, normalized_username: username, display_name: `TEST ONLY restore ${label}` });
  check(!profile.error, `Profile setup failed: ${label}`);
  return fixture;
}
async function login(fixture) {
  const result = await request("username-login", { username: fixture.username, password: fixture.password, accessMode: "named_remote" });
  check(result.status === 200 && result.body.accessToken, "Username login failed");
  const session = await fixture.client.auth.setSession({ access_token: result.body.accessToken, refresh_token: result.body.refreshToken });
  check(!session.error, "Provider session setup failed");
  return result.body;
}
async function factor(fixture, name) {
  const enrolled = await fixture.client.auth.mfa.enroll({ factorType: "totp", friendlyName: name });
  check(!enrolled.error, "Factor enrollment failed");
  const verified = await fixture.client.auth.mfa.challengeAndVerify({ factorId: enrolled.data.id, code: totp(enrolled.data.totp.secret) });
  check(!verified.error, "Factor verification failed");
  return { id: enrolled.data.id, secret: enrolled.data.totp.secret };
}
async function token(fixture) { return (await fixture.client.auth.getSession()).data.session?.access_token; }
async function proxyVerify(fixture, recoveryCaseId, factorId, code) {
  const verified = await request("mfa-recovery-audit-proxy", { action: "verification", recoveryCaseId, factorId, code }, await token(fixture));
  check(verified.status === 200 && verified.body.accessToken && verified.body.refreshToken, "Audited MFA verification failed");
  const session = await fixture.client.auth.setSession({ access_token: verified.body.accessToken, refresh_token: verified.body.refreshToken });
  check(!session.error, "Audited MFA session update failed");
}
async function proxyFactor(fixture, recoveryCaseId) {
  const enrolled = await request("mfa-recovery-audit-proxy", { action: "enrollment", recoveryCaseId }, await token(fixture));
  check(enrolled.status === 200 && enrolled.body.id && enrolled.body.totp?.secret, "Audited factor enrollment failed");
  await proxyVerify(fixture, recoveryCaseId, enrolled.body.id, totp(enrolled.body.totp.secret));
  return enrolled.body.id;
}
async function runFlow(owner, target, count) {
  await login(target); const lost = await factor(target, `lost-${randomUUID()}`);
  const backup = count === 2 ? await factor(target, `backup-${randomUUID()}`) : null;
  const start = await request("start-mfa-recovery", { userReference: target.id, factorId: lost.id, verificationMethod: "in_person" }, await token(owner));
  check(start.status === 200 && start.body.remainingFactorRequired === Boolean(backup), `${count}-factor recovery start failed`);
  const recovery = await login(target);
  check(recovery.mfaRecoveryRequired && recovery.remainingFactorRequired === Boolean(backup), `${count}-factor recovery routing failed`);
  const denied = await target.client.rpc("get_my_access_context");
  check(!denied.error && denied.data?.length === 0, "Recovery session received ordinary access");
  if (backup) {
    const early = await request("confirm-mfa-recovery-factor", { recoveryCaseId: recovery.recoveryCaseId }, await token(target));
    check(early.status !== 200, "Remaining-factor check accepted AAL1");
    const validCode = totp(backup.secret);
    const invalidCode = validCode === "000000" ? "999999" : "000000";
    const invalid = await target.client.auth.mfa.challengeAndVerify({ factorId: backup.id, code: invalidCode });
    check(Boolean(invalid.error), "Invalid authenticator code was accepted");
    const wrongCase = await request("confirm-mfa-recovery-factor", { recoveryCaseId: randomUUID() }, await token(target));
    check(wrongCase.status !== 200, "Wrong recovery case was accepted");
    const verified = await target.client.auth.mfa.challengeAndVerify({ factorId: backup.id, code: validCode });
    check(!verified.error, "Direct remaining factor verification failed");
    const bypass = await request("confirm-mfa-recovery-factor", { recoveryCaseId: recovery.recoveryCaseId }, await token(target));
    check(bypass.status !== 200, "Direct provider verification bypassed required audit evidence");
    await proxyVerify(target, recovery.recoveryCaseId, backup.id, totp(backup.secret));
    const confirm = await request("confirm-mfa-recovery-factor", { recoveryCaseId: recovery.recoveryCaseId }, await token(target));
    check(confirm.status === 200, "Remaining factor confirmation failed");
  }
  const directReplacement = await factor(target, `direct-${randomUUID()}`);
  const bypassCompletion = await request("complete-mfa-recovery", { recoveryCaseId: recovery.recoveryCaseId, replacementFactorId: directReplacement.id }, await token(target));
  check(bypassCompletion.status !== 200, "Direct provider enrollment and verification bypassed the audit gate");
  // Simulate a lost enrollment response: the first provider factor remains,
  // so the next enrollment must succeed without reusing its friendly name.
  const interrupted = await request("mfa-recovery-audit-proxy", { action: "enrollment", recoveryCaseId: recovery.recoveryCaseId }, await token(target));
  check(interrupted.status === 200 && interrupted.body.id, "Interrupted enrollment setup failed");
  const replacementId = await proxyFactor(target, recovery.recoveryCaseId);
  check(replacementId !== interrupted.body.id, "Repeated enrollment reused a factor");
  const body = { recoveryCaseId: recovery.recoveryCaseId, replacementFactorId: replacementId };
  const currentToken = await token(target);
  const wrongFactor = await request("complete-mfa-recovery", { ...body, replacementFactorId: lost.id }, currentToken);
  check(wrongFactor.status !== 200, "Lost factor was accepted as replacement");
  const wrongUser = await request("complete-mfa-recovery", body, await token(owner));
  check(wrongUser.status !== 200, "Wrong user completed recovery");
  const results = await Promise.all([request("complete-mfa-recovery", body, currentToken), request("complete-mfa-recovery", body, currentToken)]);
  check(results.filter((r) => r.status === 200 && r.body.completed === true).length === 1, `${count}-factor concurrent completion did not produce exactly one success`);
  const replay = await request("complete-mfa-recovery", body, currentToken);
  check(replay.status !== 200, "Recovery replay accepted");
  const fresh = await login(target);
  check(!fresh.mfaRecoveryRequired, "Fresh sign-in remains in recovery");
  console.log(`${count}-factor recovery and concurrent completion passed`);
}

try {
  stage = "synthetic fixtures";
  const manager = await makeUser("restore.manager"); const one = await makeUser("restore.one"); const two = await makeUser("restore.two");
  console.log(`Synthetic test accounts retained: ${manager.username}, ${one.username}, ${two.username}`);
  const permission = await admin.from("user_permissions").insert({ user_id: manager.id, permission_code: "users.manage", granted_by: manager.id });
  check(!permission.error, "Manager permission setup failed");
  stage = "manager MFA"; await login(manager); await factor(manager, `restore-manager-${randomUUID()}`);
  stage = "one-factor recovery"; await runFlow(manager, one, 1);
  stage = "two-factor recovery"; await runFlow(manager, two, 2);
} catch (error) {
  console.error(`FAIL at ${stage}: ${error instanceof Error ? error.message : "unknown failure"}`);
  process.exitCode = 1;
}