// Isolated fake-data restore only. Synthetic account and movement are retained.
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ref = "fobffznfdhijvjuoxmde";
const product = "19000000-0000-4000-8000-000000000001";
const group = "0c8b8240-1502-4d7a-a6fe-b62d63ba0015";
const url = `https://${ref}.supabase.co`;
const keys = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "projects", "api-keys", `--remote=${ref}`, "--reveal", "--output", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const service = keys.find((key) => key.name === "service_role")?.api_key;
const anon = keys.find((key) => key.name === "anon")?.api_key;
if (!service || !anon) throw new Error("Isolated test keys unavailable");
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, service, options);
const client = createClient(url, anon, options);
function check(value, message) { if (!value) throw new Error(message); }
const username = `test.restore.receive.${randomUUID().slice(0, 8)}`;
const password = `Synthetic ${randomBytes(24).toString("hex")}!`;
const operation = randomUUID();
let stage = "fixture verification";
try {
  const fixture = await admin.from("material_products").select("display_name,is_archived").eq("id", product).single();
  check(!fixture.error && fixture.data.display_name.startsWith("TEST ONLY") && !fixture.data.is_archived, "Synthetic product not confirmed");
  const stock = await admin.from("substrate_stock_groups").select("full_roll_count,metres_per_roll,product_id").eq("id", group).single();
  check(!stock.error && stock.data.product_id === product && stock.data.metres_per_roll === 4000, "Synthetic stock group not confirmed");
  stage = "synthetic account";
  const created = await admin.auth.admin.createUser({ email: `${username}@example.invalid`, password, email_confirm: true });
  check(!created.error && created.data.user, "Synthetic account creation failed");
  const userId = created.data.user.id;
  console.log(`Retained synthetic account: ${username}; operation: ${operation}`);
  const profile = await admin.from("user_profiles").insert({ user_id: userId, username, normalized_username: username, display_name: "TEST ONLY - restored receive" });
  check(!profile.error, "Synthetic profile setup failed");
  stage = "sign in";
  const response = await fetch(`${url}/functions/v1/username-login`, { method: "POST", headers: { apikey: anon, "Content-Type": "application/json" }, body: JSON.stringify({ username, password, accessMode: "named_remote" }) });
  const login = await response.json();
  check(response.ok && login.accessToken && login.refreshToken, "Synthetic sign-in failed");
  const session = await client.auth.setSession({ access_token: login.accessToken, refresh_token: login.refreshToken });
  check(!session.error, "Synthetic session setup failed");
  stage = "duplicate receive";
  const args = { operation_id: operation, product_id: product, item_count: 1, metres_per_roll: 4000, order_id: null };
  const first = await client.rpc("receive_inventory", args);
  check(!first.error, "Receive failed; inspect retained operation before retrying");
  const second = await client.rpc("receive_inventory", args);
  check(!second.error && first.data === second.data, "Duplicate receive was not idempotent");
  const after = await admin.from("substrate_stock_groups").select("full_roll_count").eq("id", group).single();
  const movements = await admin.from("inventory_movements").select("movement_type,item_count_delta,actor_user_id").eq("operation_id", operation);
  check(!after.error && after.data.full_roll_count === stock.data.full_roll_count + 1, "Stock did not increase exactly once");
  check(!movements.error && movements.data.length === 1 && movements.data[0].movement_type === "receive" && movements.data[0].item_count_delta === 1 && movements.data[0].actor_user_id === userId, "Movement evidence did not match");
  console.log("PASS: restored username login, Receive, duplicate request and one stock/history change");
  stage = "duplicate pick";
  const pickOperation = randomUUID();
  console.log(`Retained synthetic pick operation: ${pickOperation}`);
  const pickArgs = { operation_id: pickOperation, product_id: product, stock_group_id: group };
  const pick = await client.rpc("pick_inventory", pickArgs);
  check(!pick.error, "Pick failed; inspect retained operation before retrying");
  const replay = await client.rpc("pick_inventory", pickArgs);
  check(!replay.error && pick.data === replay.data, "Duplicate Pick was not idempotent");
  const finalStock = await admin.from("substrate_stock_groups").select("full_roll_count").eq("id", group).single();
  const pickHistory = await admin.from("inventory_movements").select("movement_type,item_count_delta,actor_user_id").eq("operation_id", pickOperation);
  check(!finalStock.error && finalStock.data.full_roll_count === stock.data.full_roll_count, "Pick did not reduce stock exactly once");
  check(!pickHistory.error && pickHistory.data.length === 1 && pickHistory.data[0].movement_type === "pick" && pickHistory.data[0].item_count_delta === -1 && pickHistory.data[0].actor_user_id === userId, "Pick history did not match");
  console.log("PASS: restored Pick and duplicate request produced one stock/history change");
} catch (error) {
  console.error(`FAIL at ${stage}: ${error instanceof Error ? error.message : "unknown error"}`);
  process.exitCode = 1;
}
