export type DeliveryEvent = { messageId:string; recipient:string; attempt:string|null; event:"accepted"|"delivered"|"delayed"|"soft_bounce"|"hard_bounce"|"blocked"|"complaint"|"provider_error"; occurredAt:number };
const events:Record<string,DeliveryEvent["event"]>={request:"accepted",delivered:"delivered",deferred:"delayed",soft_bounce:"soft_bounce",hard_bounce:"hard_bounce",blocked:"blocked",invalid:"blocked",spam:"complaint",error:"provider_error"};

export async function matchesSecret(secret:string,presented:string|null):Promise<boolean> {
  if (secret.length<32 || !presented) return false;
  const encoder=new TextEncoder();
  const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",encoder.encode(secret)),crypto.subtle.digest("SHA-256",encoder.encode(presented))]);
  const left=new Uint8Array(a),right=new Uint8Array(b);let difference=0;
  for(let i=0;i<left.length;i++) difference|=(left[i] ?? 0) ^ (right[i] ?? 0);
  return difference===0;
}
// The webhook endpoint must supply its server-held custom-header secret. Never log the body or secret.
export async function validateBrevoWebhook(secret:string, presented:string|null, body:unknown):Promise<DeliveryEvent|null> {
  if(!await matchesSecret(secret,presented) || typeof body!=="object" || body===null) return null;
  const raw=body as Record<string,unknown>;
  const event=typeof raw.event === "string" ? events[raw.event] : undefined;
  if (!event || typeof raw["message-id"]!=="string" || !raw["message-id"] || typeof raw.email!=="string" || !raw.email || typeof raw.ts_event!=="number" || !Number.isSafeInteger(raw.ts_event) || raw.ts_event<=0) return null;
  const attempt=typeof raw["X-Mailin-custom"] === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw["X-Mailin-custom"]) ? raw["X-Mailin-custom"] : null;
  return {messageId:raw["message-id"].replace(/^<|>$/g,""),recipient:raw.email,attempt,event,occurredAt:raw.ts_event};
}

export async function handleBrevoWebhook(request:Request,secret:string,record:(event:DeliveryEvent)=>Promise<boolean>):Promise<Response> {
  if(request.method!=="POST" || !secret) return new Response(null,{status:403});
  try {
    const raw=await request.text();
    if(raw.length>16384) return new Response(null,{status:413});
    const body:unknown=JSON.parse(raw);
    const event=await validateBrevoWebhook(secret,request.headers.get("x-printlab-webhook-secret"),body);
    if(!event) return new Response(null,{status:403});
    return new Response(null,{status:await record(event) ? 204 : 422});
  } catch {return new Response(null,{status:503});}
}
