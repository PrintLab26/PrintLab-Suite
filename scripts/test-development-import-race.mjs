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
const username=`test.importrace.${randomUUID().slice(0,8)}`;
const product=`TEST ONLY import ${username}`;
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
  check(!(await admin.from("user_profiles").insert({user_id:userId,username,normalized_username:username,display_name:"TEST ONLY - Task 30 race owner"})).error,"Could not create profile");
  check(!(await admin.from("user_permissions").insert({user_id:userId,permission_code:"inventory.orders_manage"})).error,"Could not grant order permission");
  const login=await fetch(`${env.VITE_SUPABASE_URL}/functions/v1/username-login`,{method:"POST",headers:{apikey:env.VITE_SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"},body:JSON.stringify({username,password,accessMode:"named_remote"})});
  const tokens=await login.json(); check(login.ok && tokens.accessToken && tokens.refreshToken,"Test login failed");
  check(!(await client.auth.setSession({access_token:tokens.accessToken,refresh_token:tokens.refreshToken})).error,"Session setup failed");
  const factor=await client.auth.mfa.enroll({factorType:"totp",friendlyName:"Synthetic task 30 race"}); check(!factor.error,"MFA enrollment failed");
  check(!(await client.auth.mfa.challengeAndVerify({factorId:factor.data.id,code:totp(factor.data.totp.secret)})).error,"MFA verification failed");
  console.log(`READY ${userId}`);
  await new Promise(resolve=>process.stdin.once("data",resolve));
  stage="synthetic import setup";
  const importId=randomUUID();
  const csv=`name,place,min,count,supplier,code,width,length\n${product},TEST,0,1,TEST ONLY,${username},330,4000`;
  const mapping={name:0,location:1,threshold:2,quantity:3,supplier:4,code:5,width:6,length:7};
  const approved=await client.rpc("approve_inventory_import",{p_id:importId,p_kind:"substrate",p_file:`\\x${Buffer.from(csv).toString("hex")}`,p_mapping:mapping,p_counts:[1],p_skips:[null]});
  check(!approved.error && approved.data===importId,"Synthetic import approval failed");
  const found=await client.from("material_products").select("id").eq("display_name",product).single();
  check(!found.error && found.data,"Synthetic imported product missing");
  console.log(`RACE_READY ${found.data.id}`);
  await new Promise(resolve=>process.stdin.once("data",resolve));
  stage="simultaneous withdrawal and order";
  const request={operationId:randomUUID(),orderId:randomUUID(),action:"create",productId:found.data.id,version:null,count:1,metres:4000,orderDate:"2026-12-01",expectedDate:"2026-12-02",bestBefore:"",supplier:"TEST ONLY",reference:"TEST ONLY import race",notes:"",reason:""};
  const started=Date.now();
  const [withdraw,order]=await Promise.all([client.rpc("withdraw_inventory_import",{p_id:importId,p_reason:"TEST ONLY race"}),client.rpc("manage_inventory_order",{p_request:request})]);
  const elapsed=Date.now()-started;
  const wins=Number(!withdraw.error && withdraw.data===true)+Number(!order.error);
  check(elapsed>=500,"Requests did not overlap the held product lock");
  check(wins===1,`Expected one success; withdrawal=${withdraw.error?.code ?? "ok"}, order=${order.error?.code ?? "ok"}`);
  const productAfter=await client.from("material_products").select("is_archived").eq("id",found.data.id).single();
  const orders=await client.from("inventory_orders").select("id").eq("product_id",found.data.id);
  check(!productAfter.error && !orders.error && (productAfter.data.is_archived ? orders.data.length===0 : orders.data.length===1),"Race left an inconsistent result");
  console.log(`PASS: overlapping withdrawal/order conflict; one succeeded, consistent final state (${elapsed} ms)`);
} catch(error) {
  console.error(`FAIL at ${stage}: ${error instanceof Error ? error.message.split("\n")[0] : "unknown error"}`); process.exitCode=1;
  if (error && typeof error === "object" && "stderr" in error && error.stderr) {
    const lines=String(error.stderr).split(/\r?\n/).filter(line=>line.includes("test-development-import-browser.py\", line ") || line.includes("TimeoutError:"));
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
