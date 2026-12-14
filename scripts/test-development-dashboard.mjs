// Explicitly authorized fake-data Development test. Secrets stay in process memory.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ref = "wfthuzatvwvcfyszyogu";
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter(line => /^[A-Z_]+=/.test(line)).map(line => { const at=line.indexOf("="); return [line.slice(0,at),line.slice(at+1).trim().replace(/^["']|["']$/g, "")]; }));
if (env.VITE_SUPABASE_URL !== `https://${ref}.supabase.co`) throw new Error("Expected fake-data Development only");
const keys = JSON.parse(execFileSync(process.execPath,["node_modules/supabase/dist/supabase.js","projects","api-keys",`--remote=${ref}`,"--reveal","--output","json"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]}));
const key = keys.find(item => item.name === "service_role")?.api_key;
if (!key) throw new Error("Development administrator key unavailable");
const admin=createClient(env.VITE_SUPABASE_URL,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const client=createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const username=`test.dashboard.${randomUUID().slice(0,8)}`;
const movement=104;
const password=`Synthetic ${randomBytes(24).toString("hex")}!`;
let userId; let stage="setup";
function check(value, message) { if (!value) throw new Error(message); }
function totp(secret) {
  const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits="";
  for (const char of secret.toUpperCase().replace(/=+$/, "")) bits+=alphabet.indexOf(char).toString(2).padStart(5,"0");
  const keyBytes=Buffer.from(bits.match(/.{8}/g).map(part=>parseInt(part,2)));
  const counter=Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
  const digest=createHmac("sha1",keyBytes).update(counter).digest(); const offset=digest[19]&15;
  return String((digest.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,"0");
}
try {
  const created=await admin.auth.admin.createUser({email:`${username}@example.invalid`,password,email_confirm:true});
  check(!created.error && created.data.user,"Could not create test account"); userId=created.data.user.id;
  check(!(await admin.from("user_profiles").insert({user_id:userId,username,normalized_username:username,display_name:"TEST ONLY - Task 27 dashboard"})).error,"Could not create profile");
  check(!(await admin.from("user_permissions").insert({user_id:userId,permission_code:"inventory.orders_manage"})).error,"Could not assign review permission");
  const login=await fetch(`${env.VITE_SUPABASE_URL}/functions/v1/username-login`,{method:"POST",headers:{apikey:env.VITE_SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"},body:JSON.stringify({username,password,accessMode:"named_remote"})});
  const tokens=await login.json(); check(login.ok && tokens.accessToken && tokens.refreshToken,"Test login failed");
  check(!(await client.auth.setSession({access_token:tokens.accessToken,refresh_token:tokens.refreshToken})).error,"Session setup failed");
  const factor=await client.auth.mfa.enroll({factorType:"totp",friendlyName:"Synthetic task 27"}); check(!factor.error,"MFA enrollment failed");
  check(!(await client.auth.mfa.challengeAndVerify({factorId:factor.data.id,code:totp(factor.data.totp.secret)})).error,"MFA verification failed");
  const before=await client.rpc("inventory_dashboard_snapshot");
  check(!before.error && before.data.variances.some(item=>item.id===movement),"Expected labelled synthetic variance is unavailable");
  const beforeProduct=before.data.products.find(item=>item.id==="19000000-0000-4000-8000-000000000001");
  check(beforeProduct && beforeProduct.stock!==null,"Synthetic stock unavailable");
  stage="headless browser";
  const python=`${process.env.USERPROFILE}\\.agents\\runtimes\\webapp-testing\\Scripts\\python.exe`;
  const output=execFileSync(python,["scripts/test-development-dashboard-browser.py"],{input:JSON.stringify({username,password,secret:factor.data.totp.secret}),encoding:"utf8",stdio:["pipe","pipe","pipe"],timeout:120000});
  console.log(output.trim());
  stage="server verification";
  const reviewed=await client.rpc("reviewed_receipt_variances",{p_movement_ids:[movement]});
  const after=await client.rpc("inventory_dashboard_snapshot");
  check(!reviewed.error && reviewed.data.some(row=>row.movement_id===movement),"Variance review not recorded");
  check(!after.error && !after.data.variances.some(item=>item.id===movement) && after.data.products.find(item=>item.id===beforeProduct.id)?.stock===beforeProduct.stock,"Review did not resolve or changed stock");
  console.log("PASS: labelled synthetic variance review recorded without changing stock");
} catch(error) {
  console.error(`FAIL at ${stage}: ${error instanceof Error ? error.message.split("\n")[0] : "unknown error"}`); process.exitCode=1;
  if (error && typeof error === "object" && "stderr" in error && error.stderr) {
    const lines=String(error.stderr).split(/\r?\n/).filter(line=>line.includes("test-development-dashboard-browser.py\", line ") || line.includes("TimeoutError:"));
    for (const line of lines) console.error(line);
  }
  if (error && typeof error === "object" && "stdout" in error && error.stdout) for (const line of String(error.stdout).split(/\r?\n/)) if (line.startsWith("STAGE") || line.startsWith("AUTH RESPONSE") || line.startsWith("REQUEST FAILED") || line === "BROWSER CONSOLE ERROR") console.error(line);
} finally {
  if (userId) {
    const failures=[];
    const factors=await admin.auth.admin.mfa.listFactors({userId});
    if (factors.error) failures.push("factor listing");
    for (const factor of factors.data?.factors ?? []) if ((await admin.auth.admin.mfa.deleteFactor({userId,id:factor.id})).error) failures.push("factor removal");
    if ((await client.auth.signOut({scope:"global"})).error) failures.push("session revocation");
    if ((await admin.from("user_permissions").delete().eq("user_id",userId)).error) failures.push("permission removal");
    if ((await admin.from("user_profiles").update({is_active:false}).eq("user_id",userId)).error) failures.push("profile deactivation");
    if ((await admin.auth.admin.updateUserById(userId,{password:randomBytes(32).toString("hex"),ban_duration:"876000h"})).error) failures.push("account ban");
    const profile=await admin.from("user_profiles").select("is_active").eq("user_id",userId).single();
    const permissions=await admin.from("user_permissions").select("permission_code").eq("user_id",userId);
    const remainingFactors=await admin.auth.admin.mfa.listFactors({userId});
    const user=await admin.auth.admin.getUserById(userId);
    if (profile.error || profile.data?.is_active !== false || permissions.error || permissions.data.length || remainingFactors.error || remainingFactors.data.factors.length || user.error || !user.data.user?.banned_until) failures.push("cleanup verification");
    if (failures.length) { console.error(`CLEANUP FAILED for ${username}: ${failures.join(", ")}`); process.exitCode=1; }
    else console.log(`PASS: temporary account ${username} disabled, banned, and stripped of permissions and MFA factors`);
  }
}
