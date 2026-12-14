// Development rehearsal only. This script deliberately refuses every project
// except the fake-data project and is not a production recovery tool.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ref = "wfthuzatvwvcfyszyogu";
const cli = "node_modules/supabase/dist/supabase.js";
const [ownerId, reference, previousCaseId] = process.argv.slice(2);
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ownerId ?? "") ||
    !/^[a-zA-Z0-9_-]{8,64}$/.test(reference ?? "") ||
    (previousCaseId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(previousCaseId))) {
  throw new Error("Supply the verified Development fake-owner UUID, safe incident reference, and optional previous case UUID.");
}
if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("An interactive terminal is required.");
function hidden(prompt) {
  return new Promise((resolve, reject) => {
    let value = "";
    process.stdout.write(prompt);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    const onData = (chunk) => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\u0003") { process.stdin.setRawMode(false); process.stdin.pause(); reject(new Error("Cancelled")); return; }
        if (char === "\r" || char === "\n") {
          process.stdin.off("data", onData); process.stdin.setRawMode(false); process.stdin.pause();
          process.stdout.write("\n"); resolve(value); return;
        }
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else if (char >= " ") value += char;
      }
    };
    process.stdin.on("data", onData);
  });
}
function cliJson(args) {
  return JSON.parse(execFileSync(process.execPath, [cli, ...args], {
    encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
  }));
}
let passphrase = await hidden("Owner: enter the new password (hidden): ");
let confirmation = await hidden("Owner: repeat the new password (hidden): ");
if (passphrase !== confirmation || [...passphrase].length < 15) throw new Error("Password confirmation or length failed; no recovery was started.");
confirmation = "";
const keys = cliJson(["projects", "api-keys", `--remote=${ref}`, "--reveal", "--output", "json"]);
const service = keys.find((key) => key.name === "service_role")?.api_key;
const anon = keys.find((key) => key.name === "anon")?.api_key;
if (!service || !anon) throw new Error("Development credentials unavailable.");
const client = createClient(`https://${ref}.supabase.co`, service, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const capability = randomBytes(32).toString("base64url");
const digest = createHash("sha256").update(capability).digest("hex");
const sql = previousCaseId
  ? `select app_private.retry_provider_admin_recovery('${ownerId}'::uuid, '${previousCaseId}'::uuid, decode('${digest}','hex'), '${reference}') as case_id`
  : `select app_private.begin_provider_admin_recovery('${ownerId}'::uuid, decode('${digest}','hex'), '${reference}') as case_id`;
const started = cliJson(["db", "query", `--remote=${ref}`, "--yes", "--output", "json", sql]);
const caseId = started.rows?.[0]?.case_id;
if (!caseId) throw new Error("Recovery start did not return a case; verify state before retrying.");
const factors = await client.auth.admin.mfa.listFactors({ userId: ownerId });
let clean = !factors.error;
for (const factor of factors.data?.factors ?? []) {
  const removed = await client.auth.admin.mfa.deleteFactor({ userId: ownerId, id: factor.id });
  clean = clean && !removed.error;
}
const marked = await client.rpc("mark_owner_break_glass_provider_cleanup", {
  p_recovery_case_id: caseId, p_succeeded: clean,
});
if (!clean || marked.error || marked.data !== true) throw new Error(`Provider cleanup needs trusted repair; reference ${caseId}`);
let replaced = false;
while (!replaced) {
  const response = await fetch(`https://${ref}.supabase.co/functions/v1/complete-owner-break-glass-password`, {
    method: "POST", headers: { apikey: anon, "Content-Type": "application/json" },
    body: JSON.stringify({ capability, password: passphrase }),
  });
  if (response.ok) { replaced = true; break; }
  const result = await response.json().catch(() => ({}));
  if (result.code !== "PASSWORD_TOO_SHORT" && result.code !== "PASSWORD_REJECTED") {
    throw new Error(`Password recovery incomplete; reference ${caseId}. Keep access denied and investigate.`);
  }
  process.stdout.write("Password rejected; choose another.\n");
  passphrase = await hidden("Owner: enter the new password (hidden): ");
  confirmation = await hidden("Owner: repeat the new password (hidden): ");
  if (passphrase !== confirmation) throw new Error(`Confirmation failed; reference ${caseId}. Keep access denied and investigate.`);
  confirmation = "";
}
passphrase = "";
process.stdout.write(`Password replaced for Development case ${caseId}. Sign in to enroll TOTP and confirm a replacement pack.\n`);
