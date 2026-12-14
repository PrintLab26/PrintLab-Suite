import { expect, it, vi } from "vitest";
import { BrevoEmailProvider } from "./brevo-email.ts";

const message = { idempotencyKey:"11111111-1111-4111-8111-111111111111", sender:{email:"sender@example.invalid",name:"TEST ONLY"}, recipient:"recipient@example.invalid", subject:"TEST ONLY", text:"Synthetic message" };
it("maps acceptance and passes a stable idempotency key without sending a real email",async()=>{
  const transport=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({messageId:"synthetic-id"}),{status:201}));
  expect(await new BrevoEmailProvider("synthetic-key",transport).send(message)).toEqual({status:"accepted",providerMessageId:"synthetic-id"});
  const request=transport.mock.calls[0]?.[1];
  expect(JSON.parse(String(request?.body)) as unknown).toMatchObject({headers:{idempotencyKey:message.idempotencyKey},to:[{email:message.recipient}]});
});
it("leaves lost responses, provider failures and malformed successes uncertain without retrying",async()=>{
  const transport=vi.fn<typeof fetch>().mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(new Response("failure",{status:503})).mockResolvedValueOnce(new Response("{}",{status:201}));
  const provider=new BrevoEmailProvider("synthetic-key",transport);
  for(let i=0;i<3;i++) expect(await provider.send(message)).toEqual({status:"uncertain"});
  expect(transport).toHaveBeenCalledTimes(3);
});
