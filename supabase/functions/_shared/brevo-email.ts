import type { EmailAttemptResult, TransactionalEmail, TransactionalEmailProvider } from "./transactional-email.ts";

// Instantiated only by trusted server code; transport is injectable for fake tests.
export class BrevoEmailProvider implements TransactionalEmailProvider {
  constructor(private readonly apiKey: string, private readonly transport: typeof fetch = fetch) {}

  async send(message: TransactionalEmail): Promise<EmailAttemptResult> {
    if (!this.apiKey || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(message.idempotencyKey)) return { status: "uncertain" };
    try {
      const response = await this.transport("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": this.apiKey, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ sender: message.sender, to: [{ email: message.recipient }], subject: message.subject, textContent: message.text, headers: { idempotencyKey: message.idempotencyKey, "X-Mailin-custom": message.idempotencyKey } }),
      });
      if (!response.ok) return { status: "uncertain" };
      const body: unknown = await response.json();
      if (typeof body !== "object" || body === null || !("messageId" in body) || typeof body.messageId !== "string" || !body.messageId.trim()) return { status: "uncertain" };
      return { status: "accepted", providerMessageId: body.messageId.replace(/^<|>$/g, "") };
    } catch { return { status: "uncertain" }; }
  }
}
