// Isolated restore integration: fake provider only, retained labelled evidence.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { SupabaseEmailOutbox } from "../supabase/functions/_shared/supabase-email-outbox.ts";
import { BrevoEmailProvider } from "../supabase/functions/_shared/brevo-email.ts";
import { dispatchOne } from "../supabase/functions/_shared/email-dispatch.ts";
import { handleBrevoWebhook } from "../supabase/functions/_shared/brevo-webhook.ts";

const ref = "odrbsxryocpyuolrrejs";
const keys = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "projects", "api-keys", `--remote=${ref}`, "--reveal", "--output", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const key = keys.find((item) => item.name === "service_role")?.api_key;
if (!key) throw new Error("Isolated restore administrator key unavailable");
const client = createClient(`https://${ref}.supabase.co`, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const pending = await client.from("email_outbox").select("id").in("status", ["pending", "processing"]).limit(1);
if (pending.error || pending.data.length) throw new Error("Outbox is not empty; stopped before creating an entry");
const operation = randomUUID(), attempt = randomUUID(), address = `test-only-${operation}@example.invalid`, messageId = `test-only-${operation}`;
const queued = await client.rpc("enqueue_email", { deterministic_key: `TEST-ONLY-RESTORE-INTEGRATION-${operation}`, event_type: "TEST_ONLY_integration", recipient_addresses: [address], template_key: "TEST_ONLY", safe_payload: { subject: "Synthetic restore integration", text: "TEST ONLY. No email was sent." } });
if (queued.error || !queued.data) throw new Error("Synthetic outbox entry could not be created");
const transport = async () => new Response(JSON.stringify({ messageId: `<${messageId}>` }), { status: 201, headers: { "content-type": "application/json" } });
const result = await dispatchOne(new SupabaseEmailOutbox(client, { email: "sender@example.invalid", name: "TEST ONLY" }, "fake"), new BrevoEmailProvider("synthetic-key", transport), { environment: "development", allowedTestRecipients: [address], attempt });
if (result !== "finished") throw new Error("Synthetic delivery was not confirmed; inspect labelled outbox before retrying");
const secret = "synthetic-test-secret-0123456789-abcdef";
const request = new Request("https://example.invalid", { method: "POST", headers: { "x-printlab-webhook-secret": secret }, body: JSON.stringify({ event: "delivered", "message-id": messageId, email: address, ts_event: Math.floor(Date.now() / 1000), "X-Mailin-custom": attempt }) });
const response = await handleBrevoWebhook(request, secret, async (event) => { const row = await client.rpc("record_email_provider_event", { p_message_id: event.messageId, p_recipient: event.recipient, p_event: event.event, p_occurred_at: new Date(event.occurredAt * 1000).toISOString(), p_attempt: event.attempt }); if (row.error) throw new Error("Fake delivery event failed"); return row.data === true; });
if (response.status !== 204) throw new Error("Synthetic webhook was not recorded");
const saved = await client.from("email_outbox").select("status,provider_message_id").eq("id", queued.data).single();
if (saved.error || saved.data.status !== "delivered" || saved.data.provider_message_id !== messageId) throw new Error("Synthetic delivery status was not retained");
console.log("PASS: restored outbox, fake provider and synthetic authenticated delivery event; no email sent");
