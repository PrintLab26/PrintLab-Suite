import { expect, it, vi } from "vitest";
import { dispatchOne, type EmailOutbox } from "./email-dispatch.ts";
import type { TransactionalEmailProvider } from "./transactional-email.ts";

const claimed={id:1,attempt:"synthetic-attempt",message:{idempotencyKey:"11111111-1111-4111-8111-111111111111",sender:{email:"sender@example.invalid",name:"TEST"},recipient:"test@example.invalid",subject:"[TEST] inventory",text:"Synthetic"}};
it("records provider acceptance through the outbox",async()=>{
  const outbox:EmailOutbox={claim:vi.fn().mockResolvedValue(claimed),finish:vi.fn().mockResolvedValue(true)};
  const provider:TransactionalEmailProvider={send:vi.fn().mockResolvedValue({status:"accepted",providerMessageId:"fake-id"})};
  expect(await dispatchOne(outbox,provider,{environment:"development",allowedTestRecipients:[claimed.message.recipient],attempt:claimed.attempt})).toBe("finished");
  expect(outbox.finish).toHaveBeenCalledWith(1,claimed.attempt,{status:"accepted",providerMessageId:"fake-id"});
});
it("holds an ambiguous result and never sends unapproved Development mail",async()=>{
  const outbox:EmailOutbox={claim:vi.fn().mockResolvedValue(claimed),finish:vi.fn().mockResolvedValue(true)};
  const provider:TransactionalEmailProvider={send:vi.fn().mockRejectedValue(new Error("lost response"))};
  await dispatchOne(outbox,provider,{environment:"development",allowedTestRecipients:[claimed.message.recipient],attempt:claimed.attempt});
  expect(outbox.finish).toHaveBeenCalledWith(1,claimed.attempt,{status:"uncertain"});
  await dispatchOne(outbox,provider,{environment:"development",allowedTestRecipients:[],attempt:claimed.attempt});
  expect(provider.send).toHaveBeenCalledTimes(1);
  expect(outbox.finish).toHaveBeenLastCalledWith(1,claimed.attempt,{status:"confirmed_failure"});
});
it("does not repeat a send if recording its result fails",async()=>{
  const outbox:EmailOutbox={claim:vi.fn().mockResolvedValue(claimed),finish:vi.fn().mockRejectedValue(new Error("database unavailable"))};
  const provider:TransactionalEmailProvider={send:vi.fn().mockResolvedValue({status:"accepted",providerMessageId:"fake-id"})};
  expect(await dispatchOne(outbox,provider,{environment:"development",allowedTestRecipients:[claimed.message.recipient],attempt:claimed.attempt})).toBe("uncertain");
  expect(provider.send).toHaveBeenCalledTimes(1);
});
