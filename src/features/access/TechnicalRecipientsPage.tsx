import { useEffect,useMemo,useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { InventoryModal } from "../../shared/components/InventoryModal";
type Recipient={id:string;email:string;enabled:boolean;version:number};
type Request={operationId:string;recipientId:string;action:"save"|"remove";version:number|null;email:string;enabled:boolean};
export function TechnicalRecipientsPage(){
  const {language}=useI18n();const text=(en:string,da:string)=>language==="da"?da:en;const client=useMemo(()=>getSupabaseBrowserClient(),[]);
  const [rows,setRows]=useState<Recipient[]>([]);const [editing,setEditing]=useState<Recipient|null>(null);const [email,setEmail]=useState("");const [enabled,setEnabled]=useState(true);const [pending,setPending]=useState<Request|null>(null);const [attempted,setAttempted]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  async function load(){const r=await client.rpc("list_technical_recipients") as {data:Recipient[]|null;error:unknown};if(r.error || !r.data) throw new Error("load");setRows(r.data);}
  useEffect(()=>{void Promise.resolve().then(load).catch(()=>{setError("load");});},[]); // eslint-disable-line react-hooks/exhaustive-deps
  function review(action:"save"|"remove",row?:Recipient){
    if(action==="save" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())){setError("invalid");return;}
    setError("");setAttempted(false);setPending({operationId:crypto.randomUUID(),recipientId:row?.id??editing?.id??crypto.randomUUID(),action,version:row?.version??editing?.version??null,email:action==="remove" ? row?.email ?? "" : email.trim(),enabled:action==="remove" ? row?.enabled ?? false : enabled});
  }
  async function confirm(){
    if(!pending || busy)return;setBusy(true);setError("");setAttempted(true);
    try {const r=await client.rpc("manage_technical_recipient",{p_request:pending});if(r.error?.message==="PRINTLAB_STALE_RECIPIENT"){setPending(null);await load();setError("stale");return;}if(r.error?.code==="23505"){setPending(null);setError("duplicate");return;}if(r.error)throw r.error;setPending(null);setEditing(null);setEmail("");setEnabled(true);await load();}
    catch{setError("uncertain");}finally{setBusy(false);}
  }
  const errorNotice = error ? <p role="alert">{error==="invalid"?text("Enter a valid email address.","Indtast en gyldig e-mailadresse."):error==="duplicate"?text("This address is already registered.","Denne adresse er allerede registreret."):error==="stale"?text("The recipient changed. Review the current settings.","Modtageren er ændret. Gennemse indstillingerne."):error==="uncertain"?text("The result is uncertain. Retry the same action.","Resultatet er usikkert. Prøv samme handling igen."):text("Recipients could not be loaded.","Modtagere kunne ikke indlæses.")}</p>:null;
  const editor = !pending?<div className="substrate-form action-panel"><h3>{editing?text("Edit recipient","Redigér modtager"):text("Add recipient","Tilføj modtager")}</h3><label><span>{text("Email address","E-mailadresse")}</span><input type="email" value={email} onChange={e=>{setEmail(e.target.value);}} /></label><label><input type="checkbox" checked={enabled} onChange={e=>{setEnabled(e.target.checked);}} /><span>{text("Recipient enabled","Modtager aktiv")}</span></label><button type="button" onClick={()=>{review("save");}}>{text("Review recipient","Gennemse modtager")}</button>{editing?<button type="button" onClick={()=>{setEditing(null);setEmail("");setEnabled(true);}}>{text("Cancel","Annullér")}</button>:null}</div>:<div className="substrate-form action-panel"><p>{pending.action==="remove"?text("Remove recipient","Fjern modtager"):text("Save recipient","Gem modtager")}: {pending.email} · {pending.enabled?text("Enabled","Aktiv"):text("Disabled","Deaktiveret")}</p><button type="button" disabled={busy} onClick={()=>{void confirm();}}>{text("Confirm","Bekræft")}</button>{!attempted?<button type="button" onClick={()=>{setPending(null);}}>{text("Back","Tilbage")}</button>:null}</div>;
  return <section className="inventory-page"><h2>{text("Technical alert recipients","Modtagere af tekniske alarmer")}</h2><p>{text("These recipients receive sanitized critical incident alerts separately from inventory notifications.","Disse modtagere får rensede kritiske alarmer separat fra lagernotifikationer.")}</p>
    {!editing ? errorNotice : null}
    {editing ? <InventoryModal title={text("Edit recipient","Redigér modtager")} busy={busy || (attempted && !!pending)} onClose={()=>{setEditing(null);setPending(null);setEmail("");setEnabled(true);setError("");}}>{errorNotice}{editor}</InventoryModal> : editor}

    <h3>{text("Recipients","Modtagere")}</h3><ul>{rows.map(row=><li key={row.id}>{row.email} · {row.enabled?text("Enabled","Aktiv"):text("Disabled","Deaktiveret")} <button type="button" disabled={!!pending} onClick={()=>{setEditing(row);setEmail(row.email);setEnabled(row.enabled);}}>{text("Edit","Redigér")}</button> <button type="button" disabled={!!pending} onClick={()=>{review("remove",row);}}>{text("Remove","Fjern")}</button></li>)}</ul>
  </section>;
}
