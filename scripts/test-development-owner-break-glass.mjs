// Disposable Slice 3R-4 provider test for PrintLab Suite Development only.
// Readable passwords, pack keys, capabilities, TOTP secrets/codes, and tokens
// stay in process memory and are never printed or written to disk.
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ref = "wfthuzatvwvcfyszyogu";
const url = `https://${ref}.supabase.co`;
const keys = JSON.parse(execFileSync(process.execPath, [
  "node_modules/supabase/dist/supabase.js", "projects", "api-keys",
  `--remote=${ref}`, "--reveal", "--output", "json",
], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const serviceKey = keys.find((key) => key.name === "service_role")?.api_key;
const publicKey = keys.find((key) => key.name === "anon")?.api_key;
if (!serviceKey || !publicKey) throw new Error("Development test keys are unavailable");

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, serviceKey, options);
const ownerClient = createClient(url, publicKey, options);
let owner;
let stage = "initialization";
let packIdentifier;
let replacementPackIdentifier;
let cleanupNeeded = false;
const browserMode = process.env.PRINTLAB_BROWSER_TEST === "1";
const providerAdminMode = process.env.PRINTLAB_PROVIDER_ADMIN_TEST === "1";
const interactiveAdminMode = providerAdminMode && process.env.PRINTLAB_ADMIN_INTERACTIVE_TEST === "1";
const retryAdminMode = interactiveAdminMode && process.env.PRINTLAB_ADMIN_RETRY_TEST === "1";

function check(ok, message) { if (!ok) throw new Error(message); }
function password() { return `Synthetic recovery ${randomBytes(24).toString("hex")}!`; }
function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.toUpperCase().replace(/=+$/, "")) bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const bytes = Buffer.from(bits.match(/.{8}/g).map((value) => parseInt(value, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hmac = createHmac("sha1", bytes).update(counter).digest(); const offset = hmac[19] & 15;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, "0");
}
async function request(name, body, token) {
  const response = await fetch(`${url}/functions/v1/${name}`, {
    method: "POST",
    headers: { apikey: publicKey, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}
async function token() { return (await ownerClient.auth.getSession()).data.session?.access_token; }
async function usernameLogin(username, currentPassword) {
  return request("username-login", { username, password: currentPassword, accessMode: "named_remote" });
}
async function establishAal2(currentPassword) {
  const login = await usernameLogin(owner.username, currentPassword);
  check(login.status === 200 && login.body.accessToken, "Owner username login failed");
  check(!(login.body.ownerBreakGlassRequired || login.body.mfaRecoveryRequired || login.body.recoveryRequired), "Owner unexpectedly entered recovery");
  check(!(await ownerClient.auth.setSession({ access_token: login.body.accessToken, refresh_token: login.body.refreshToken })).error, "Owner session setup failed");
  const enrollment = await ownerClient.auth.mfa.enroll({ factorType: "totp", friendlyName: `owner-break-glass-${randomUUID()}` });
  check(!enrollment.error, "Owner factor enrollment failed");
  const verification = await ownerClient.auth.mfa.challengeAndVerify({ factorId: enrollment.data.id, code: totp(enrollment.data.totp.secret) });
  check(!verification.error, "Owner factor verification failed");
  return enrollment.data.id;
}
async function prepareOwner() {
  const found = await admin.from("user_profiles").select("user_id,username,is_active").like("username", "fake.owner.%");
  check(!found.error && found.data?.length === 1 && !found.data[0].is_active, "Reusable designated fake owner inventory is unexpected");
  const profile = found.data[0]; const identity = await admin.auth.admin.getUserById(profile.user_id);
  check(!identity.error && identity.data.user?.email, "Designated fake owner Auth identity is unavailable");
  const initialPassword = password();
  owner = { id: profile.user_id, username: profile.username, password: initialPassword };
  cleanupNeeded = true;
  check(!(await admin.auth.admin.updateUserById(owner.id, { password: initialPassword, ban_duration: "none" })).error, "Fake owner provider activation failed");
  check(!(await admin.from("user_profiles").update({ is_active: true }).eq("user_id", owner.id)).error, "Fake owner profile activation failed");
  check(!(await admin.from("user_permissions").insert({ user_id: owner.id, permission_code: "users.manage", granted_by: owner.id })).error, "Fake owner permission setup failed");
  return initialPassword;
}
function runBrowserFlow(fixture) {
  const python = "C:/Users/Printlab/.agents/runtimes/webapp-testing/Scripts/python.exe";
  try {
    return execFileSync(python, ["scripts/test-development-owner-break-glass-browser.py"], {
      input: JSON.stringify(fixture), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  } catch (error) {
    const detail = error?.stderr?.toString().split(/\r?\n/u).slice(-12).join(" ").trim();
    throw new Error(`Browser harness failed: ${detail || "no diagnostic"}`);
  }
}

try {
  stage = "preparing designated fake owner";
  const initialPassword = await prepareOwner();
  stage = "establishing owner AAL2";
  await establishAal2(initialPassword);

  stage = "creating and activating initial pack";
  let first = await request("manage-owner-break-glass-pack", { action: "generate" }, await token());
  check(first.status === 200 && first.body.packId && first.body.packIdentifier && first.body.recoveryKey, "Initial pack generation failed");
  packIdentifier = first.body.packIdentifier;
  const firstConfirmed = await request("manage-owner-break-glass-pack", { action: "confirm", packId: first.body.packId }, await token());
  check(firstConfirmed.status === 200 && firstConfirmed.body.confirmed, "Initial pack confirmation failed");

  stage = "checking immediate replacement invalidation";
  const abandoned = await request("manage-owner-break-glass-pack", { action: "generate" }, await token());
  check(abandoned.status === 200 && abandoned.body.packId, "Abandoned replacement setup failed");
  const status = await request("manage-owner-break-glass-pack", { action: "status" }, await token());
  check(status.status === 200 && !status.body.pack, "Previous pack remained active during replacement");
  const oldPackUse = await request("start-owner-break-glass", { username: owner.username, packIdentifier, recoveryKey: first.body.recoveryKey });
  check(oldPackUse.status !== 200, "Invalidated old pack was accepted");
  const latest = await request("manage-owner-break-glass-pack", { action: "generate" }, await token());
  check(latest.status === 200 && latest.body.packId, "Second replacement setup failed");
  const staleConfirm = await request("manage-owner-break-glass-pack", { action: "confirm", packId: abandoned.body.packId }, await token());
  check(staleConfirm.status !== 200, "Superseded pending pack was accepted");
  const confirmed = await request("manage-owner-break-glass-pack", { action: "confirm", packId: latest.body.packId }, await token());
  check(confirmed.status === 200 && confirmed.body.confirmed, "Replacement pack confirmation failed");
  first = latest;
  packIdentifier = first.body.packIdentifier;

  if (browserMode) {
    stage = "real browser owner recovery";
    const replacementPassword = password();
    console.log(runBrowserFlow({ username: owner.username, pack_identifier: packIdentifier, recovery_key: first.body.recoveryKey, replacement_password: replacementPassword, owner_session: (await ownerClient.auth.getSession()).data.session }));
    console.log(JSON.stringify({ result: "passed", project: "PrintLab Suite Development", projectRef: ref, ownerId: owner.id, checks: ["phone-public-pack", "phone-password", "phone-totp", "phone-replacement-pack", "fresh-sign-in", "desktop-overflow", "browser-console"] }));
  } else {
  stage = "checking generic invalid response";
  const invalid = await request("start-owner-break-glass", { username: owner.username, packIdentifier, recoveryKey: `PLS-RK-${randomBytes(32).toString("base64url")}` });
  check(invalid.status !== 200 && invalid.body.code === "RECOVERY_UNAVAILABLE" && !invalid.body.safeReference, "Invalid pack response was not generic");

  stage = "racing valid pack consumption";
  const recoveryBody = { username: owner.username, packIdentifier, recoveryKey: first.body.recoveryKey };
  let recovery;
  if (interactiveAdminMode) {
    stage = "interactive administrator tool";
    const args = ["scripts/provider-admin-recovery-development.mjs", owner.id, "TESTREF01"];
    if (retryAdminMode) {
      const digest = createHash("sha256").update(randomBytes(32)).digest("hex");
      const sql = `select app_private.begin_provider_admin_recovery('${owner.id}'::uuid,decode('${digest}','hex'),'TESTREF00') as case_id`;
      const result = JSON.parse(execFileSync(process.execPath, [
        "node_modules/supabase/dist/supabase.js", "db", "query", `--remote=${ref}`, "--yes", "--output", "json", sql,
      ], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
      check(result.rows?.[0]?.case_id, "Failed-case setup did not start");
      const failure = await admin.rpc("mark_owner_break_glass_provider_cleanup", { p_recovery_case_id: result.rows[0].case_id, p_succeeded: false });
      check(!failure.error && failure.data === true, "Failed-case setup did not lock");
      const attempt = () => new Promise((resolve) => {
        const retryDigest = createHash("sha256").update(randomBytes(32)).digest("hex");
        const retrySql = `select app_private.retry_provider_admin_recovery('${owner.id}'::uuid,'${result.rows[0].case_id}'::uuid,decode('${retryDigest}','hex'),'TESTRACE1') as case_id`;
        execFile(process.execPath, ["node_modules/supabase/dist/supabase.js", "db", "query", `--remote=${ref}`, "--yes", "--output", "json", retrySql],
          { encoding: "utf8" }, (error, stdout, stderr) => resolve(error
            ? (stderr.includes("PRINTLAB_RECOVERY_DENIED") ? "denied" : "unexpected-error")
            : JSON.parse(stdout).rows?.[0]?.case_id));
      });
      const retryResults = await Promise.all([attempt(), attempt()]);
      check(retryResults.filter((value) => value === "denied").length === 1 &&
        retryResults.filter((value) => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value)).length === 1,
      "Concurrent retry did not produce one successor and one explicit denial");
      args.push(retryResults.find((value) => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value)));
    }
    const child = spawnSync(process.execPath, args, { stdio: "inherit" });
    check(child.status === 0, "Interactive administrator tool failed");
    recovery = { interactive: true };
  } else if (providerAdminMode) {
    const capability = randomBytes(32).toString("base64url");
    const digest = createHash("sha256").update(capability).digest("hex");
    const sql = `select app_private.begin_provider_admin_recovery('${owner.id}'::uuid,decode('${digest}','hex'),'TESTREF01') as case_id`;
    const result = JSON.parse(execFileSync(process.execPath, [
      "node_modules/supabase/dist/supabase.js", "db", "query", `--remote=${ref}`, "--yes", "--output", "json", sql,
    ], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
    const caseId = result.rows?.[0]?.case_id;
    check(caseId, "Administrator recovery did not start");
    const factors = await admin.auth.admin.mfa.listFactors({ userId: owner.id });
    check(!factors.error, "Administrator factor listing failed");
    for (const factor of factors.data.factors) {
      check(!(await admin.auth.admin.mfa.deleteFactor({ userId: owner.id, id: factor.id })).error, "Administrator factor deletion failed");
    }
    const marked = await admin.rpc("mark_owner_break_glass_provider_cleanup", { p_recovery_case_id: caseId, p_succeeded: true });
    check(!marked.error && marked.data === true, "Administrator cleanup confirmation failed");
    recovery = { capability };
  } else {
    const starts = await Promise.all([request("start-owner-break-glass", recoveryBody), request("start-owner-break-glass", recoveryBody)]);
    const successes = starts.filter((result) => result.status === 200 && result.body.capability);
    check(successes.length === 1, "Concurrent pack use did not produce exactly one success");
    recovery = successes[0].body;
  }

  stage = "checking replay and ordinary denial";
  const replay = await request("start-owner-break-glass", recoveryBody);
  check(replay.status !== 200 && replay.body.code === "RECOVERY_UNAVAILABLE", "Consumed pack replay succeeded");
  const denied = await ownerClient.rpc("get_my_access_context");
  check(!denied.error && denied.data?.length === 0, "Pre-recovery owner session retained ordinary access");

  stage = "checking screened password retry and capability replay";
  const replacementPassword = interactiveAdminMode ? "Synthetic!BlueMossCopperRiver789" : password();
  if (!interactiveAdminMode) {
    const rejected = await request("complete-owner-break-glass-password", { capability: recovery.capability, password: "short" });
    check(rejected.status === 400 && rejected.body.code === "PASSWORD_TOO_SHORT", "Weak recovery password was not rejected safely");
    const replaced = await request("complete-owner-break-glass-password", { capability: recovery.capability, password: replacementPassword });
    check(replaced.status === 200 && replaced.body.completed, "Owner password replacement failed");
    const capabilityReplay = await request("complete-owner-break-glass-password", { capability: recovery.capability, password: password() });
    check(capabilityReplay.status !== 200, "Consumed password capability replay succeeded");
  }

  stage = "binding recovery-only sign-in";
  const recoveryLogin = await usernameLogin(owner.username, replacementPassword);
  check(recoveryLogin.status === 200 && recoveryLogin.body.ownerBreakGlassRequired && recoveryLogin.body.recoveryCaseId, "Owner recovery sign-in was not routed correctly");
  check(!(await ownerClient.auth.setSession({ access_token: recoveryLogin.body.accessToken, refresh_token: recoveryLogin.body.refreshToken })).error, "Recovery-only session setup failed");
  const recoveryDenied = await ownerClient.rpc("get_my_access_context");
  check(!recoveryDenied.error && recoveryDenied.data?.length === 0, "Recovery-only session received ordinary access");

  stage = "enrolling replacement factor through audited proxy";
  const enrolled = await request("owner-break-glass-factor-proxy", { action: "enrollment", recoveryCaseId: recoveryLogin.body.recoveryCaseId }, await token());
  check(enrolled.status === 200 && enrolled.body.id && enrolled.body.totp?.secret, "Replacement factor enrollment failed");
  const wrongCode = totp(enrolled.body.totp.secret) === "000000" ? "999999" : "000000";
  const invalidCode = await request("owner-break-glass-factor-proxy", { action: "verification", recoveryCaseId: recoveryLogin.body.recoveryCaseId, factorId: enrolled.body.id, code: wrongCode }, await token());
  check(invalidCode.status !== 200, "Invalid replacement TOTP was accepted");
  const verified = await request("owner-break-glass-factor-proxy", { action: "verification", recoveryCaseId: recoveryLogin.body.recoveryCaseId, factorId: enrolled.body.id, code: totp(enrolled.body.totp.secret) }, await token());
  check(verified.status === 200 && verified.body.accessToken && verified.body.refreshToken, "Replacement TOTP verification failed");
  check(!(await ownerClient.auth.setSession({ access_token: verified.body.accessToken, refresh_token: verified.body.refreshToken })).error, "AAL2 recovery session update failed");

  stage = "generating and confirming replacement pack";
  const replacement = await request("finish-owner-break-glass", { action: "generate", recoveryCaseId: recoveryLogin.body.recoveryCaseId }, await token());
  check(replacement.status === 200 && replacement.body.packId && replacement.body.packIdentifier && replacement.body.recoveryKey, "Replacement pack generation failed");
  replacementPackIdentifier = replacement.body.packIdentifier;
  const finishBody = { action: "confirm", recoveryCaseId: recoveryLogin.body.recoveryCaseId, factorId: enrolled.body.id, packId: replacement.body.packId };
  const completions = await Promise.all([request("finish-owner-break-glass", finishBody, await token()), request("finish-owner-break-glass", finishBody, await token())]);
  check(completions.filter((result) => result.status === 200 && result.body.completed).length === 1, "Concurrent recovery completion did not produce exactly one success");
  const completionReplay = await request("finish-owner-break-glass", finishBody, await token());
  check(completionReplay.status !== 200, "Completed recovery replay succeeded");

  stage = "checking fresh ordinary sign-in";
  const fresh = await usernameLogin(owner.username, replacementPassword);
  check(fresh.status === 200 && fresh.body.accessToken && !fresh.body.ownerBreakGlassRequired, "Fresh sign-in remained trapped in owner recovery");
  console.log(JSON.stringify({
    result: "passed", project: "PrintLab Suite Development", projectRef: ref,
    ownerId: owner.id, packIdentifier, replacementPackIdentifier,
    checks: ["initial-pack", "immediate-invalidation", "stale-pending-denial", "generic-failure", retryAdminMode ? "interactive-retry-and-race" : interactiveAdminMode ? "interactive-administrator" : providerAdminMode ? "provider-admin-start" : "consume-race", "replay", "ordinary-denial", ...(!interactiveAdminMode ? ["password-screen", "capability-replay"] : []), "recovery-only", "invalid-totp", "replacement-factor", "completion-race", "fresh-sign-in"],
  }));
  }
} catch (error) {
  console.error(JSON.stringify({ result: "failed", stage, message: error instanceof Error ? error.message : "unknown failure", ownerId: owner?.id ?? null }));
  process.exitCode = 1;
} finally {
  if (cleanupNeeded) {
    const factors = await admin.auth.admin.mfa.listFactors({ userId: owner.id });
    for (const factor of factors.data?.factors ?? []) await admin.auth.admin.mfa.deleteFactor({ id: factor.id, userId: owner.id });
    await ownerClient.auth.signOut({ scope: "global" });
    await admin.from("user_permissions").delete().eq("user_id", owner.id);
    await admin.from("user_profiles").update({ is_active: false }).eq("user_id", owner.id);
    await admin.auth.admin.updateUserById(owner.id, { password: randomBytes(32).toString("hex"), ban_duration: "876000h" });
    {
      const cleanupSql = `update public.break_glass_packs set pack_status='invalidated', invalidated_at=now() where owner_user_id='${owner.id}'::uuid and pack_status in ('active','pending_confirmation'); update public.account_recovery_cases set recovery_state='failed',completed_at=now(),safe_result_code='cancelled_by_trusted_repair' where target_user_id='${owner.id}'::uuid and recovery_state in ('pending','recovery_only','provider_cleanup_required'); insert into public.session_revocations(session_id,user_id,revoked_by,reason_code) select id,user_id,null,'security_event' from auth.sessions where user_id='${owner.id}'::uuid on conflict(session_id) do nothing;`;
      try {
        execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "db", "query", `--remote=${ref}`, "--yes", cleanupSql], { stdio: "ignore" });
      } catch {
        console.error("Fake-owner database cleanup failed; inspect Development before further testing.");
        process.exitCode = 1;
      }
    }
  }
}
