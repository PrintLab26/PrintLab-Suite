// Finalize cleanup of the explicitly named synthetic MFA test identities.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const ref = "wfthuzatvwvcfyszyogu";
const keys = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "projects", "api-keys", `--remote=${ref}`, "--reveal", "--output", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const admin = createClient(`https://${ref}.supabase.co`, keys.find((key) => key.name === "service_role").api_key, { auth: { persistSession: false, autoRefreshToken: false } });
const profiles = await admin.from("user_profiles").select("user_id,username,is_active").like("username", "fake.%");
if (profiles.error || profiles.data.length !== 3 || profiles.data.some((profile) => profile.is_active)) throw new Error("Unexpected fixture inventory; cleanup stopped.");
for (const profile of profiles.data) {
  const result = await admin.auth.admin.updateUserById(profile.user_id, { password: randomBytes(24).toString("hex"), ban_duration: "876000h" });
  if (result.error) throw new Error("A fixture could not be disabled; verify cleanup.");
}
console.log("Synthetic Auth identities disabled.");
