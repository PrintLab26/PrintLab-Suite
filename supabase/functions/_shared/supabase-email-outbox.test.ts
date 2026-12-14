import { expect,it,vi } from "vitest";
import { SupabaseEmailOutbox } from "./supabase-email-outbox.ts";
import { dispatchOne } from "./email-dispatch.ts";

it("passes a claimed message to a fake provider and records acceptance",async()=>{
  const rpc=vi.fn<(name:string,args:Record<string,unknown>)=>Promise<{data:unknown;error:unknown}>>().mockImplementation((name)=>Promise.resolve(name === "claim_email_outbox" ? {data:[{id:7,recipient_addresses:["test@example.invalid"],safe_payload:{subject:"Stock alert",text:"Synthetic"}}],error:null} : {data:true,error:null}));
  const provider={send:vi.fn().mockResolvedValue({status:"accepted",providerMessageId:"fake-message"})};
  const outbox=new SupabaseEmailOutbox({rpc},{email:"sender@example.invalid",name:"TEST"},"fake");
  const outcome=await dispatchOne(outbox,provider,{environment:"development",allowedTestRecipients:["test@example.invalid"],attempt:"11111111-1111-4111-8111-111111111111"});
  expect(outcome).toBe("finished");
  expect(provider.send).toHaveBeenCalledWith(expect.objectContaining({subject:"[TEST] Stock alert"}));
  expect(rpc).toHaveBeenCalledWith("finish_email_outbox",{p_id:7,p_attempt:"11111111-1111-4111-8111-111111111111",p_result:"accepted",p_provider:"fake",p_message_id:"fake-message"});
});
