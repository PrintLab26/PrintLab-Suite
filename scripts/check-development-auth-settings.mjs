// Read non-secret public Auth settings from fake-data Development only.
import { readFileSync } from "node:fs";

const values = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/)
  .filter(line => /^[A-Z_]+=/.test(line))
  .map(line => { const at = line.indexOf("="); return [line.slice(0, at), line.slice(at + 1).trim().replace(/^["']|["']$/g, "")]; }));
if (values.VITE_SUPABASE_URL !== "https://wfthuzatvwvcfyszyogu.supabase.co" || !values.VITE_SUPABASE_PUBLISHABLE_KEY) throw new Error("Expected fake-data Development configuration");
const response = await fetch(`${values.VITE_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: values.VITE_SUPABASE_PUBLISHABLE_KEY } });
if (!response.ok) throw new Error("Could not read Development Auth settings");
const settings = await response.json();
if (typeof settings.disable_signup !== "boolean") throw new Error("Development signup setting is unavailable");
console.log(`Development public signups disabled: ${settings.disable_signup}`);
console.log(`Development email provider enabled: ${settings.external?.email === true}`);
console.log(`Development anonymous sign-in enabled: ${typeof settings.external?.anonymous_users === "boolean" ? settings.external.anonymous_users : "not exposed"}`);
if (settings.disable_signup) {
  // An empty request cannot create an account or initiate an email.
  const attempt = await fetch(`${values.VITE_SUPABASE_URL}/auth/v1/signup`, {
    method: "POST", headers: { apikey: values.VITE_SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" }, body: "{}",
  });
  const body = await attempt.json();
  console.log(`Empty public signup rejected: ${!attempt.ok}; code: ${typeof body.code === "string" ? body.code : "not provided"}`);
}
