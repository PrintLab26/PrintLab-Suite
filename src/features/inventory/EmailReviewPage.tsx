import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";

type Item={id:number;event_type:string;recipient_addresses:string[];created_at:string;status:string;final_result_code:string|null};
export function EmailReviewPage() {
  const {language}=useI18n();const text=(en:string,da:string)=>language === "da" ? da : en;
  const client=useMemo(()=>getSupabaseBrowserClient(),[]);
  const [items,setItems]=useState<Item[]>([]);const [selected,setSelected]=useState<Item|null>(null);const [reason,setReason]=useState("");const [error,setError]=useState(false);const [busy,setBusy]=useState(false);
  async function load(){const r=await client.rpc("list_email_delivery_status") as {data:Item[]|null;error:unknown};if(r.error || !r.data) throw new Error("load");setItems(r.data);}
  useEffect(()=>{void Promise.resolve().then(load).catch(()=>{setError(true);});},[]); // eslint-disable-line react-hooks/exhaustive-deps
  async function approve(){
    if(!selected || !reason.trim() || busy) return;setBusy(true);setError(false);
    try {const r=await client.rpc("review_uncertain_email",{p_id:selected.id,p_reason:reason.trim()}) as {data:boolean|null;error:unknown};if(r.error || !r.data) throw new Error("review");setSelected(null);setReason("");await load();}
    catch {setError(true);} finally {setBusy(false);}
  }
  async function retry(item:Item){
    setBusy(true);setError(false);
    try {const r=await client.rpc("retry_failed_email",{p_id:item.id}) as {data:boolean|null;error:unknown};if(r.error || !r.data) throw new Error("retry");await load();}
    catch {setError(true);} finally {setBusy(false);}
  }
  return <section className="inventory-page"><h2>{text("Email delivery review","Gennemgang af e-maillevering")}</h2><p>{text("These messages may already have been sent. Check delivery before approving a resend.","Disse beskeder kan allerede være sendt. Kontrollér leveringen før du godkender genafsendelse.")}</p><Link to="/technical-events">{text("Technical events","Tekniske hændelser")}</Link>{error ? <p role="alert">{text("Review could not be completed. Refresh and check the current status.","Gennemgangen kunne ikke fuldføres. Opdatér og kontrollér den aktuelle status.")}</p> : null}
    <ul>{items.map(item=><li key={item.id}>{item.event_type} · {item.recipient_addresses.join(", ")} · {item.created_at} · {item.status} · {item.final_result_code} {item.status === "needs_review" ? <button type="button" onClick={()=>{setSelected(item);}}>{text("Review resend","Gennemse genafsendelse")}</button> : item.status === "failed" && item.final_result_code === "confirmed_failure" ? <button type="button" disabled={busy} onClick={()=>{void retry(item);}}>{text("Retry failed send","Prøv mislykket afsendelse igen")}</button> : null}</li>)}</ul>
    {selected ? <div className="substrate-form"><p>{text("A resend could create a duplicate email.","Genafsendelse kan oprette en dublet af e-mailen.")} {selected.recipient_addresses.join(", ")}</p><label><span>{text("Reason","Årsag")}</span><input value={reason} onChange={e=>{setReason(e.target.value);}} /></label><button type="button" disabled={busy || !reason.trim()} onClick={()=>{void approve();}}>{text("Approve resend","Godkend genafsendelse")}</button><button type="button" disabled={busy} onClick={()=>{setSelected(null);}}>{text("Back","Tilbage")}</button></div> : null}
  </section>;
}
