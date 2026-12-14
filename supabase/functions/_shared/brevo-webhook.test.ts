import { expect,it } from "vitest";
import { handleBrevoWebhook, validateBrevoWebhook } from "./brevo-webhook.ts";

it("authenticates and maps delivery events without retaining provider bodies",async()=>{
  const raw={event:"soft_bounce","message-id":"synthetic-id",email:"test@example.invalid",ts_event:1730000000,subject:"not retained"};
  const secret="synthetic-test-secret-0123456789-abcdef";
  expect(await validateBrevoWebhook(secret,secret,raw)).toEqual({event:"soft_bounce",messageId:"synthetic-id",recipient:"test@example.invalid",attempt:null,occurredAt:1730000000});
  expect(await validateBrevoWebhook(secret,"wrong",raw)).toBeNull();
  expect(await validateBrevoWebhook(secret,null,raw)).toBeNull();
  expect(await validateBrevoWebhook(secret,secret,{...raw,event:"unexpected"})).toBeNull();
});
it("does not record an unauthenticated webhook",async()=>{
  let recorded=false;
  const request=new Request("https://example.invalid",{method:"POST",body:JSON.stringify({event:"delivered","message-id":"x",email:"test@example.invalid",ts_event:1730000000})});
  const response=await handleBrevoWebhook(request,"synthetic",()=>{recorded=true;return Promise.resolve(true);});
  expect(response.status).toBe(403);expect(recorded).toBe(false);
});
