// Isolated fake-data restore only. Synthetic account and movement are retained.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const ref = "fobffznfdhijvjuoxmde";
const product = "19000000-0000-4000-8000-000000000001";
const group = "0c8b8240-1502-4d7a-a6fe-b62d63ba0015";
const url = `https://${ref}.supabase.co`;
const keys = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "projects", "api-keys", `--remote=${ref}`, "--reveal", "--output", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const service = keys.find((item) => item.name === "service_role")?.api_key;
const anon = keys.find((item) => item.name === "anon")?.api_key;
if (!service || !anon) throw new Error("Isolated restore keys unavailable");
const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
const username = `test.restore.offline.${randomUUID().slice(0, 8)}`;
const password = `Synthetic ${randomBytes(24).toString("hex")}!`;
const output = `tmp/restore-offline-${randomUUID()}`;
function check(value, message) { if (!value) throw new Error(message); }
let server;
let stage = "synthetic fixture";
try {
  const fixture = await admin.from("material_products").select("display_name,is_archived").eq("id", product).single();
  check(!fixture.error && fixture.data.display_name.startsWith("TEST ONLY") && !fixture.data.is_archived, "Synthetic product not confirmed");
  const before = await admin.from("substrate_stock_groups").select("full_roll_count,metres_per_roll,product_id").eq("id", group).single();
  check(!before.error && before.data.product_id === product && before.data.metres_per_roll === 4000, "Synthetic group not confirmed");
  stage = "local test build";
  execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", output], { env: { ...process.env, VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: anon }, stdio: "ignore", timeout: 90000 });
  console.log(`Retained local test build: ${output}`);
  server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--outDir", output, "--host", "::1", "--port", "5173", "--strictPort"], { stdio: "ignore" });
  let ready = false;
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null) throw new Error("Preview server unavailable");
    try { if ((await fetch("http://[::1]:5173/")).ok) { ready = true; break; } } catch { /* Wait for preview. */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  check(ready, "Preview server did not start");
  stage = "synthetic account";
  const created = await admin.auth.admin.createUser({ email: `${username}@example.invalid`, password, email_confirm: true });
  check(!created.error && created.data.user, "Synthetic account creation failed");
  const userId = created.data.user.id;
  console.log(`Retained synthetic account: ${username}`);
  const profile = await admin.from("user_profiles").insert({ user_id: userId, username, normalized_username: username, display_name: "TEST ONLY - restored offline receipt" });
  check(!profile.error, "Synthetic profile setup failed");
  stage = "offline browser workflow";
  const python = join(process.env.USERPROFILE, ".agents", "runtimes", "webapp-testing", "Scripts", "python.exe");
  const result = execFileSync(python, ["scripts/test-restored-offline-browser.py"], { input: JSON.stringify({ username, password, product }), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], timeout: 90000 });
  console.log(result.trim());
  stage = "stock and history";
  const after = await admin.from("substrate_stock_groups").select("full_roll_count").eq("id", group).single();
  const movements = await admin.from("inventory_movements").select("movement_type,item_count_delta").eq("actor_user_id", userId).eq("product_id", product);
  check(!after.error && after.data.full_roll_count === before.data.full_roll_count + 1, "Stock did not increase exactly once");
  check(!movements.error && movements.data.length === 1 && movements.data[0].movement_type === "receive" && movements.data[0].item_count_delta === 1, "Movement evidence did not match");
  console.log("PASS: exactly one synthetic offline receipt changed restored stock");
} catch (error) {
  console.error(`FAIL at ${stage}: ${error instanceof Error && !error.message.startsWith("Command failed") ? error.message : "workflow failed; inspect before retrying"}`);
  if (error && typeof error === "object" && "stderr" in error && error.stderr) console.error(String(error.stderr).split("\n").slice(-5).join("\n"));
  process.exitCode = 1;
} finally {
  server?.kill();
}
