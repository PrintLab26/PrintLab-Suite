// Synthetic development-only recovery tests. No credential is printed or persisted.
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ref = "wfthuzatvwvcfyszyogu";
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
  const email = `${username}@example.com`; // Synthetic identity; no email is sent.
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  check(!created.error && created.data.user, `Auth fixture creation failed: ${label} (${created.error?.code ?? "unknown"})`);
  const fixture = { id: created.data.user.id, username, password, email, client: createClient(url, publicKey, options) };
  fixtures.push(fixture);
  const profile = await admin.from("user_profiles").insert({ user_id: fixture.id, username, normalized_username: username, display_name: `Synthetic ${label}` });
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
async function reuseOwner() {
  const found = await admin.from("user_profiles").select("user_id,username,is_active").like("username", "fake.owner.%");
  check(!found.error && found.data?.length === 1 && !found.data[0].is_active, "Reusable test owner inventory is unexpected");
  const profile = found.data[0];
  const identity = await admin.auth.admin.getUserById(profile.user_id);
  check(!identity.error && identity.data.user?.email, "Reusable test owner identity unavailable");
  const fixture = { id: profile.user_id, username: profile.username, email: identity.data.user.email, password: `Fake test ${randomBytes(24).toString("hex")}!`, client: createClient(url, publicKey, options) };
  fixtures.push(fixture);
  const updated = await admin.auth.admin.updateUserById(fixture.id, { password: fixture.password, ban_duration: "none" });
  check(!updated.error, "Reusable test owner activation failed");
  const active = await admin.from("user_profiles").update({ is_active: true }).eq("user_id", fixture.id);
  check(!active.error, "Reusable test owner profile activation failed");
  return fixture;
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
async function runStartRace(owner, target) {
  await login(target);
  const lost = await factor(target, `race-lost-${randomUUID()}`);
  const body = { userReference: target.id, factorId: lost.id, verificationMethod: "in_person" };
  const ownerToken = await token(owner);
  const results = await Promise.all([
    request("start-mfa-recovery", body, ownerToken),
    request("start-mfa-recovery", body, ownerToken),
  ]);
  check(results.filter((result) => result.status === 200).length === 1, "Concurrent recovery starts did not yield exactly one success");
  const denied = await target.client.rpc("get_my_access_context");
  check(!denied.error && denied.data?.length === 0, "Concurrent recovery starts left the old session authorized");
  console.log(`Concurrent recovery starts: ${results.filter((result) => result.status === 200).length} success; old session denied`);
}
async function runBrowserFlow(owner, target, remaining = false) {
  await login(target);
  const lost = await factor(target, `browser-lost-${randomUUID()}`);
  const backup = remaining ? await factor(target, `browser-backup-${randomUUID()}`) : null;
  const started = await request("start-mfa-recovery", { userReference: target.id, factorId: lost.id, verificationMethod: "in_person" }, await token(owner));
  check(started.status === 200, "Browser fixture recovery start failed");
  const python = "C:/Users/Printlab/.agents/runtimes/webapp-testing/Scripts/python.exe";
  const output = execFileSync(python, ["scripts/test-development-mfa-browser.py"], {
    input: JSON.stringify({ username: target.username, password: target.password, backup_secret: backup?.secret }),
    encoding: "utf8", stdio: ["pipe", "pipe", "ignore"],
  });
  console.log(output.trim());
}
try {
  stage = "creating synthetic identities";
  const owner = await reuseOwner(); const one = await makeUser("one"); const two = await makeUser("two");
  stage = "binding synthetic owner";
  const permission = await admin.from("user_permissions").insert({ user_id: owner.id, permission_code: "users.manage", granted_by: owner.id });
  check(!permission.error, "Owner permission setup failed");
  const binding = await admin.rpc("bind_designated_owner", { p_owner_user_id: owner.id });
  check(!binding.error && binding.data === true, "Owner binding failed");
  stage = "authenticating synthetic owner"; await login(owner); const ownerFactor = await factor(owner, `owner-${randomUUID()}`);
  stage = "unauthorized and owner denial checks";
  const ownerBody = { userReference: owner.id, factorId: ownerFactor.id, verificationMethod: "in_person" };
  const noSession = await request("start-mfa-recovery", ownerBody);
  check(noSession.status !== 200, "Unauthenticated recovery start was accepted");
  const ownerDenied = await request("start-mfa-recovery", ownerBody, await token(owner));
  check(ownerDenied.status === 403 && ownerDenied.body.code === "OWNER_BREAK_GLASS_REQUIRED", "Owner last-factor recovery was not denied");
  await login(one);
  const nonManager = await request("start-mfa-recovery", ownerBody, await token(one));
  check(nonManager.status !== 200, "AAL1 non-manager recovery start was accepted");
  console.log("Unauthenticated, non-manager and owner last-factor denial passed");
  stage = "one-factor recovery"; await runFlow(owner, one, 1);
  stage = "two-factor recovery"; await runFlow(owner, two, 2);
  stage = "concurrent recovery starts"; const race = await makeUser("race"); await runStartRace(owner, race);
  if (process.env.PRINTLAB_BROWSER_TEST === "1") {
    stage = "real browser one-factor recovery"; const browserUser = await makeUser("browser"); await runBrowserFlow(owner, browserUser);
    stage = "real browser two-factor recovery"; const browserTwo = await makeUser("browser.two"); await runBrowserFlow(owner, browserTwo, true);
  }
} catch (error) {
  console.error(`Development MFA test failed at ${stage}: ${error instanceof Error ? error.message : "unknown failure"}`);
  process.exitCode = 1;
} finally {
  for (const fixture of fixtures) {
    const listed = await admin.auth.admin.mfa.listFactors({ userId: fixture.id });
    for (const item of listed.data?.factors ?? []) await admin.auth.admin.mfa.deleteFactor({ id: item.id, userId: fixture.id });
    await fixture.client.auth.signOut({ scope: "global" });
    await admin.from("user_permissions").delete().eq("user_id", fixture.id);
    await admin.from("user_profiles").update({ is_active: false }).eq("user_id", fixture.id);
    await admin.auth.admin.updateUserById(fixture.id, { password: randomBytes(24).toString("hex"), ban_duration: "876000h" });
  }
  console.log(`Cleanup attempted for ${fixtures.length} synthetic identities; verify cleanup separately.`);
}
