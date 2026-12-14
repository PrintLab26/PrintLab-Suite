import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleBrevoWebhook } from "../_shared/brevo-webhook.ts";

Deno.serve(async (request:Request) => {
  const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), secret=Deno.env.get("PRINTLAB_EMAIL_WEBHOOK_SECRET");
  if(!url || !key || !secret) return new Response(null,{status:503});
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  return await handleBrevoWebhook(request,secret,async event=>{
    const result=await admin.rpc("record_email_provider_event",{p_message_id:event.messageId,p_recipient:event.recipient,p_event:event.event,p_occurred_at:new Date(event.occurredAt*1000).toISOString(),p_attempt:event.attempt});
    if(result.error) throw new Error("Event recording failed");
    return result.data===true;
  });
});
