import { expect,it,vi } from "vitest";
import { BrevoEmailProvider } from "./brevo-email.ts";
import { dispatchOne } from "./email-dispatch.ts";
import { handleBrevoWebhook } from "./brevo-webhook.ts";
import { SupabaseEmailOutbox } from "./supabase-email-outbox.ts";

it("runs the fake outbox to provider to authenticated delivery-event workflow",async()=>{
  let state="pending";let providerId="";const attempt="11111111-1111-4111-8111-111111111111";
  const rpc=vi.fn<(name:string,args:Record<string,unknown>)=>Promise<{data:unknown;error:unknown}>>().mockImplementation((name,args)=>{
    if(name === "claim_email_outbox") {if(state!=="pending") return Promise.resolve({data:[],error:null});state="processing";return Promise.resolve({data:[{id:7,recipient_addresses:["test@example.invalid"],safe_payload:{subject:"Stock alert",text:"Synthetic"}}],error:null});}
    if(name === "finish_email_outbox" && state==="processing") {state=String(args.p_result);providerId=String(args.p_message_id);return Promise.resolve({data:true,error:null});}
    return Promise.resolve({data:false,error:null});
  });
  const transport=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({messageId:"<fake-message>"}),{status:201}));
  const store=new SupabaseEmailOutbox({rpc},{email:"sender@example.invalid",name:"TEST"},"fake");
  expect(await dispatchOne(store,new BrevoEmailProvider("fake-key",transport),{environment:"development",allowedTestRecipients:["test@example.invalid"],attempt})).toBe("finished");
  expect(state).toBe("accepted");expect(providerId).toBe("fake-message");
  expect(await dispatchOne(store,new BrevoEmailProvider("fake-key",transport),{environment:"development",allowedTestRecipients:["test@example.invalid"],attempt})).toBe("empty");
  const secret="synthetic-test-secret-0123456789-abcdef";
  const request=new Request("https://example.invalid",{method:"POST",headers:{"x-printlab-webhook-secret":secret},body:JSON.stringify({event:"delivered","message-id":"fake-message",email:"test@example.invalid",ts_event:1730000000})});
  const response=await handleBrevoWebhook(request,secret,event=>{if(event.messageId===providerId && event.recipient==="test@example.invalid") state=event.event;return Promise.resolve(state==="delivered");});
  expect(response.status).toBe(204);expect(state).toBe("delivered");expect(transport).toHaveBeenCalledTimes(1);
});
