// Server-only contract. A provider response is acceptance, never delivery.
export type TransactionalEmail = {
  idempotencyKey: string;
  sender: { email: string; name: string };
  recipient: string;
  subject: string;
  text: string;
};
export type EmailAttemptResult =
  | { status: "accepted"; providerMessageId: string }
  | { status: "confirmed_failure" }
  | { status: "uncertain" };
export interface TransactionalEmailProvider {
  send(message: TransactionalEmail): Promise<EmailAttemptResult>;
}
