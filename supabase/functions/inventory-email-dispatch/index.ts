import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { matchesSecret } from "../_shared/brevo-webhook.ts";
import { BrevoEmailProvider } from "../_shared/brevo-email.ts";
import { dispatchOne } from "../_shared/email-dispatch.ts";
import { SupabaseEmailOutbox } from "../_shared/supabase-email-outbox.ts";

Deno.serve(async (request:Request) => {
  const secret=Deno.env.get("PRINTLAB_EMAIL_DISPATCH_SECRET") ?? "";
  if(request.method!=="POST" || !await matchesSecret(secret,request.headers.get("x-printlab-dispatch-secret"))) return new Response(null,{status:403});
  const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), apiKey=Deno.env.get("BREVO_API_KEY"), sender=Deno.env.get("PRINTLAB_EMAIL_SENDER"), environment=Deno.env.get("PRINTLAB_EMAIL_ENVIRONMENT");
  if(!url || !key || !apiKey || !sender || (environment!=="development" && environment!=="production")) return new Response(null,{status:503});
  const approved=(Deno.env.get("PRINTLAB_EMAIL_TEST_RECIPIENTS") ?? "").split(",").map(item=>item.trim()).filter(Boolean);
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  try {
    const queued=await client.rpc("queue_inventory_delivery_emails");
    if(queued.error) throw new Error("Delivery notification queue failed");
    const incidents=await client.rpc("queue_technical_incident_alerts");
    if(incidents.error) throw new Error("Technical notification queue failed");
    const outcome=await dispatchOne(new SupabaseEmailOutbox(client,{email:sender,name:"PrintLab Suite"},"brevo"),new BrevoEmailProvider(apiKey),{environment,allowedTestRecipients:approved,attempt:crypto.randomUUID()});
    return new Response(JSON.stringify({outcome}),{status:200,headers:{"content-type":"application/json"}});
  } catch {return new Response(null,{status:503});}
});
