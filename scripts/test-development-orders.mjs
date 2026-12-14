// Explicitly authorized fake-data Development test. Secrets stay in process memory.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ref = "wfthuzatvwvcfyszyogu";
const product = "19000000-0000-4000-8000-000000000001";
const group = "0c8b8240-1502-4d7a-a6fe-b62d63ba0015";
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter(line => /^[A-Z_]+=/.test(line)).map(line => { const at=line.indexOf("="); return [line.slice(0,at),line.slice(at+1).trim().replace(/^["']|["']$/g, "")]; }));
if (env.VITE_SUPABASE_URL !== `https://${ref}.supabase.co`) throw new Error("Expected fake-data Development only");
const keys = JSON.parse(execFileSync(process.execPath,["node_modules/supabase/dist/supabase.js","projects","api-keys",`--remote=${ref}`,"--reveal","--output","json"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]}));
const key = keys.find(item => item.name === "service_role")?.api_key;
if (!key) throw new Error("Development administrator key unavailable");
const admin=createClient(env.VITE_SUPABASE_URL,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const client=createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const username=`test.orders.${randomUUID().slice(0,8)}`;
const reference=process.env.PRINTLAB_TEST_ORDER_REFERENCE || username;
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
  check(!(await admin.from("user_profiles").insert({user_id:userId,username,normalized_username:username,display_name:"TEST ONLY - Task 24 purchase orders"})).error,"Could not create profile");
  check(!(await admin.from("user_permissions").insert({user_id:userId,permission_code:"inventory.orders_manage"})).error,"Could not assign review permission");
  const login=await fetch(`${env.VITE_SUPABASE_URL}/functions/v1/username-login`,{method:"POST",headers:{apikey:env.VITE_SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"},body:JSON.stringify({username,password,accessMode:"named_remote"})});
  const tokens=await login.json(); check(login.ok && tokens.accessToken && tokens.refreshToken,"Test login failed");
  check(!(await client.auth.setSession({access_token:tokens.accessToken,refresh_token:tokens.refreshToken})).error,"Session setup failed");
  const factor=await client.auth.mfa.enroll({factorType:"totp",friendlyName:"Synthetic task 24"}); check(!factor.error,"MFA enrollment failed");
  check(!(await client.auth.mfa.challengeAndVerify({factorId:factor.data.id,code:totp(factor.data.totp.secret)})).error,"MFA verification failed");
  const before=await client.from("substrate_stock_groups").select("full_roll_count").eq("id",group).single(); check(!before.error,"Could not read synthetic stock");
  stage="headless browser";
  const python=`${process.env.USERPROFILE}\\.agents\\runtimes\\webapp-testing\\Scripts\\python.exe`;
  const output=execFileSync(python,["scripts/test-development-orders-browser.py"],{input:JSON.stringify({username,password,secret:factor.data.totp.secret,product,reference,reuse:reference!==username}),encoding:"utf8",stdio:["pipe","pipe","pipe"],timeout:120000});
  console.log(output.trim());
  stage="server verification";
  const after=await client.from("substrate_stock_groups").select("full_roll_count").eq("id",group).single();
  const moves=await client.from("inventory_movements").select("operation_id,item_count_delta,movement_type").eq("actor_user_id",userId).eq("product_id",product);
  check(!after.error && after.data.full_roll_count===before.data.full_roll_count+1,"Synthetic stock did not increase once");
  check(!moves.error && moves.data.length===1 && moves.data[0].item_count_delta===1 && moves.data[0].movement_type==="receive","Expected exactly one synthetic receipt");
  const orders=await client.from("inventory_orders").select("id,received_count,ordered_count,is_closed,close_kind,close_reason").eq("supplier_reference",reference);
  check(!orders.error && orders.data.length===1 && orders.data[0].received_count===1 && orders.data[0].ordered_count===2 && orders.data[0].is_closed && orders.data[0].close_kind==="remainder_closed","Order or remainder closure not recorded");
  const history=await client.from("inventory_order_history").select("action").eq("order_id",orders.data[0].id);
  check(!history.error && ["created","received","remainder_closed"].every(action=>history.data.some(row=>row.action===action)),"Order history missing");
  console.log("PASS: one labelled synthetic order and receipt, protected remainder closure, stock and order history");
} catch(error) {
  console.error(`FAIL at ${stage}: ${error instanceof Error ? error.message.split("\n")[0] : "unknown error"}`); process.exitCode=1;
  if (error && typeof error === "object" && "stderr" in error && error.stderr) {
    const lines=String(error.stderr).split(/\r?\n/).filter(line=>line.includes("test-development-orders-browser.py\", line ") || line.includes("TimeoutError:"));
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
