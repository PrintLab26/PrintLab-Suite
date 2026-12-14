import type { ClaimedEmail, EmailOutbox } from "./email-dispatch.ts";
import type { EmailAttemptResult } from "./transactional-email.ts";

type RpcClient={rpc(name:string,args:Record<string,unknown>):PromiseLike<{data:unknown;error:unknown}>};
type OutboxRow={id:number;recipient_addresses:string[];safe_payload:{subject?:unknown;text?:unknown}};
// Only server-owned clients may be passed here; never expose their credentials to the browser.
export class SupabaseEmailOutbox implements EmailOutbox {
  constructor(private readonly client:RpcClient,private readonly sender:{email:string;name:string},private readonly providerName:string) {}
  async claim(attempt:string):Promise<ClaimedEmail|null> {
    const result=await this.client.rpc("claim_email_outbox",{p_attempt:attempt});
    if(result.error || !Array.isArray(result.data)) throw new Error("Outbox claim failed");
    if(result.data.length===0) return null;
    const row=result.data[0] as OutboxRow;
    if(!row || !Number.isSafeInteger(row.id) || row.recipient_addresses.length!==1 || typeof row.safe_payload?.subject!=="string" || typeof row.safe_payload.text!=="string") throw new Error("Outbox payload requires review");
    const recipient=row.recipient_addresses[0];if(!recipient) throw new Error("Outbox recipient requires review");
    return {id:row.id,attempt,message:{idempotencyKey:attempt,sender:this.sender,recipient,subject:row.safe_payload.subject,text:row.safe_payload.text}};
  }
  async finish(id:number,attempt:string,result:EmailAttemptResult):Promise<boolean> {
    const response=await this.client.rpc("finish_email_outbox",{p_id:id,p_attempt:attempt,p_result:result.status,p_provider:this.providerName,p_message_id:result.status === "accepted" ? result.providerMessageId : null});
    if(response.error || typeof response.data!=="boolean") throw new Error("Outbox completion failed");
    return response.data;
  }
}
