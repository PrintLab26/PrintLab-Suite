import type { EmailAttemptResult, TransactionalEmail, TransactionalEmailProvider } from "./transactional-email.ts";

export type ClaimedEmail = { id: number; attempt: string; message: TransactionalEmail };
export interface EmailOutbox {
  claim(attempt: string): Promise<ClaimedEmail | null>;
  finish(id: number, attempt: string, result: EmailAttemptResult): Promise<boolean>;
}
// Failure to finish is intentionally not retried as a send: an expired claim is held for review.
export async function dispatchOne(outbox: EmailOutbox, provider: TransactionalEmailProvider, options: { environment: "development" | "production"; allowedTestRecipients: readonly string[]; attempt: string }): Promise<"empty" | "finished" | "uncertain"> {
  const claimed = await outbox.claim(options.attempt);
  if (!claimed) return "empty";
  let result: EmailAttemptResult;
  if (options.environment === "development" && !options.allowedTestRecipients.includes(claimed.message.recipient)) {
    result = { status: "confirmed_failure" };
  } else {
    const message=options.environment === "development" && !claimed.message.subject.startsWith("[TEST] ") ? {...claimed.message,subject:`[TEST] ${claimed.message.subject}`} : claimed.message;
    try { result = await provider.send(message); } catch { result = { status: "uncertain" }; }
  }
  try { return await outbox.finish(claimed.id, claimed.attempt, result) ? "finished" : "uncertain"; }
  catch { return "uncertain"; }
}
