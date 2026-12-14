// Development-only public abuse-limit probe. It prints response status/code
// only and never prints the synthetic recovery keys or project API key.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const ref = "wfthuzatvwvcfyszyogu";
const keys = JSON.parse(execFileSync(process.execPath, [
  "node_modules/supabase/dist/supabase.js", "projects", "api-keys",
  `--remote=${ref}`, "--reveal", "--output", "json",
], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const publicKey = keys.find((key) => key.name === "anon")?.api_key;
if (!publicKey) throw new Error("Development public key is unavailable");

const results = [];
for (let attempt = 0; attempt < 8; attempt += 1) {
  const response = await fetch(`https://${ref}.supabase.co/functions/v1/start-owner-break-glass`, {
    method: "POST",
    headers: { apikey: publicKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "fake.owner.invalid",
      packIdentifier: "PLS-00000000",
      recoveryKey: `PLS-RK-${randomBytes(32).toString("base64url")}`,
    }),
  });
  const body = await response.json();
  results.push({ status: response.status, code: body.code });
}
if (results.some((result) => result.status === 200 || result.code !== "RECOVERY_UNAVAILABLE")) {
  throw new Error("Public failure responses were not uniformly generic");
}
console.log(JSON.stringify({ result: "passed", attempts: results.length, responses: results }));
