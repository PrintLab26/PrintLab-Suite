// Fake-data Development only. Synthetic credentials stay in process memory.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const product = "19000000-0000-4000-8000-000000000001";
const group = "0c8b8240-1502-4d7a-a6fe-b62d63ba0015";
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter(line => /^[A-Z_]+=/.test(line)).map(line => { const at = line.indexOf("="); return [line.slice(0, at), line.slice(at + 1).trim().replace(/^["']|["']$/g, "")]; }));
if (env.VITE_SUPABASE_URL !== "https://wfthuzatvwvcfyszyogu.supabase.co") throw new Error("Expected fake-data Development only");
const keys = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "projects", "api-keys", "--remote=wfthuzatvwvcfyszyogu", "--reveal", "--output", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const serviceKey = keys.find(key => key.name === "service_role")?.api_key;
if (!serviceKey) throw new Error("Development service key unavailable");
const admin = createClient(env.VITE_SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const client = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const username = `test.stockrace.${randomUUID().slice(0, 8)}`;
const password = `Synthetic ${randomBytes(24).toString("hex")}!`;
let userId;
let stage = "test account setup";
function check(value, message) { if (!value) throw new Error(message); }
function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.toUpperCase().replace(/=+$/, "")) bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map(part => parseInt(part, 2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac("sha1", key).update(counter).digest(); const offset = digest[19] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, "0");
}
async function stock() {
  const result = await client.from("substrate_stock_groups").select("full_roll_count").eq("id", group).single();
  check(!result.error, "Could not read synthetic group");
  return result.data.full_roll_count;
}
async function count(operation) {
  const result = await client.from("inventory_movements").select("id", { count: "exact", head: true }).eq("operation_id", operation);
  check(!result.error, "Could not read movement count");
  return result.count;
}
async function race(name, args) { return Promise.all([client.rpc(name, args), client.rpc(name, args)]); }
try {
  const created = await admin.auth.admin.createUser({ email: `${username}@example.com`, password, email_confirm: true });
  check(!created.error && created.data.user, "Could not create synthetic Development user");
  userId = created.data.user.id;
  check(!(await admin.from("user_profiles").insert({ user_id: userId, username, normalized_username: username, display_name: "TEST ONLY - Task 21 concurrency" })).error, "Could not create synthetic profile");
  check(!(await admin.from("user_permissions").insert({ user_id: userId, permission_code: "inventory.correct" })).error, "Could not grant correction permission");
  stage = "sign in";
  const login = await fetch(env.VITE_SUPABASE_URL + "/functions/v1/username-login", {
    method: "POST", headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, accessMode: "named_remote" }),
  });
  const tokens = await login.json();
  check(login.ok && tokens.accessToken && tokens.refreshToken, "Development sign-in failed");
  check(!(await client.auth.setSession({ access_token: tokens.accessToken, refresh_token: tokens.refreshToken })).error, "Session setup failed");
  const enrolled = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: "Synthetic task 21" });
  check(!enrolled.error, "Authenticator setup failed");
  check(!(await client.auth.mfa.challengeAndVerify({ factorId: enrolled.data.id, code: totp(enrolled.data.totp.secret) })).error, "Authenticator verification failed");
  const initial = await stock();
  if (initial !== 0) {
    const reset = await client.rpc("correct_inventory", { operation_id: randomUUID(), product_id: product, stock_group_id: group, expected_count: initial, corrected_count: 0, reason_code: "other", reason_note: "TEST ONLY - task 21 test preparation" });
    check(!reset.error && await stock() === 0, "Could not prepare synthetic group");
  }
  stage = "concurrent duplicate receive";
  const receiveOp = randomUUID();
  const receive = await race("receive_inventory", { operation_id: receiveOp, product_id: product, item_count: 2, metres_per_roll: 4000, order_id: null });
  check(receive.every(r => !r.error) && receive[0].data === receive[1].data && await count(receiveOp) === 1 && await stock() === 2, "Duplicate receive invariant failed");
  stage = "concurrent duplicate pick";
  const pickOp = randomUUID();
  const duplicatePick = await race("pick_inventory", { operation_id: pickOp, product_id: product, stock_group_id: group });
  check(duplicatePick.every(r => !r.error) && duplicatePick[0].data === duplicatePick[1].data && await count(pickOp) === 1 && await stock() === 1, "Duplicate pick invariant failed");
  stage = "concurrent final-roll picks";
  const picks = [randomUUID(), randomUUID()];
  const picked = await Promise.all(picks.map(operation_id => client.rpc("pick_inventory", { operation_id, product_id: product, stock_group_id: group })));
  check(picked.filter(r => !r.error).length === 1 && picked.filter(r => r.error?.message.includes("PRINTLAB_STOCK_UNAVAILABLE")).length === 1 && await stock() === 0, "Final-roll pick invariant failed");
  check((await count(picks[0])) + (await count(picks[1])) === 1, "Final-roll history invariant failed");
  stage = "concurrent stale corrections";
  console.log("Starting simultaneous corrections");
  const corrections = [randomUUID(), randomUUID()];
  const corrected = await Promise.all(corrections.map((operation_id, index) => client.rpc("correct_inventory", { operation_id, product_id: product, stock_group_id: group, expected_count: 0, corrected_count: index + 1, reason_code: "other", reason_note: "TEST ONLY - task 21 concurrency" })));
  console.log("Correction outcomes:", corrected.map(r => r.error ? { code: r.error.code, message: r.error.message } : "success"));
  check(corrected.filter(r => !r.error).length === 1 && corrected.filter(r => r.error?.message.includes("PRINTLAB_STALE_STOCK")).length === 1, "Correction stale-stock invariant failed");
  const afterCorrection = await stock();
  check([1, 2].includes(afterCorrection) && (await count(corrections[0])) + (await count(corrections[1])) === 1, "Correction history invariant failed");
  stage = "concurrent duplicate correction";
  const correctionOp = corrections[afterCorrection - 1];
  const duplicateCorrection = await race("correct_inventory", { operation_id: correctionOp, product_id: product, stock_group_id: group, expected_count: 0, corrected_count: afterCorrection, reason_code: "other", reason_note: "TEST ONLY - task 21 concurrency" });
  check(duplicateCorrection.every(r => !r.error) && duplicateCorrection[0].data === duplicateCorrection[1].data && await count(correctionOp) === 1 && await stock() === afterCorrection, "Duplicate correction invariant failed");
  stage = "concurrent duplicate count";
  const countId = randomUUID();
  const entries = [{ product_id: product, stock_group_id: group, expected_count: afterCorrection, actual_count: afterCorrection + 1 }];
  const counted = await race("confirm_inventory_count", { count_id: countId, count_entries: entries });
  check(counted.every(r => !r.error) && counted[0].data === counted[1].data && await stock() === afterCorrection + 1, "Duplicate count invariant failed");
  const rows = await client.from("inventory_count_entries").select("movement_id").eq("count_session_id", countId);
  check(!rows.error && rows.data.length === 1 && rows.data[0].movement_id !== null, "Duplicate count history invariant failed");
  stage = "concurrent stale counts";
  const before = await stock();
  const ids = [randomUUID(), randomUUID()];
  const results = await Promise.all(ids.map((count_id, index) => client.rpc("confirm_inventory_count", { count_id, count_entries: [{ product_id: product, stock_group_id: group, expected_count: before, actual_count: before + index + 1 }] })));
  console.log("Count outcomes:", results.map(r => r.error ? { code: r.error.code, message: r.error.message } : "success"));
  check(results.filter(r => !r.error).length === 1 && results.filter(r => r.error?.message.includes("PRINTLAB_STALE_STOCK")).length === 1, "Count stale-stock invariant failed");
  const sessions = await client.from("inventory_count_sessions").select("id").in("id", ids);
  check(!sessions.error && sessions.data.length === 1 && [before + 1, before + 2].includes(await stock()), "Count atomicity invariant failed");
  console.log("PASS: simultaneous duplicate Receive, Pick and correction; last-roll Pick; stale corrections; duplicate and stale stock counts");
} catch (error) {
  console.error(`FAIL at ${stage}: ${error instanceof Error ? error.message : "unknown error"}`);
  process.exitCode = 1;
} finally {
  if (userId) {
    const cleanup = [];
    const factors = await admin.auth.admin.mfa.listFactors({ userId });
    if (factors.error) cleanup.push("factor listing");
    for (const factor of factors.data?.factors ?? []) if ((await admin.auth.admin.mfa.deleteFactor({ userId, id: factor.id })).error) cleanup.push("factor removal");
    if ((await client.auth.signOut({ scope: "global" })).error) cleanup.push("session sign-out");
    if ((await admin.from("user_permissions").delete().eq("user_id", userId)).error) cleanup.push("permission removal");
    if ((await admin.from("user_profiles").update({ is_active: false }).eq("user_id", userId)).error) cleanup.push("profile deactivation");
    if ((await admin.auth.admin.updateUserById(userId, { password: randomBytes(32).toString("hex"), ban_duration: "876000h" })).error) cleanup.push("account ban");
    if (cleanup.length) { console.error(`CLEANUP FAILED for ${username}: ${cleanup.join(", ")}`); process.exitCode = 1; }
    else console.log(`Synthetic account disabled: ${username}`);
  }
}
