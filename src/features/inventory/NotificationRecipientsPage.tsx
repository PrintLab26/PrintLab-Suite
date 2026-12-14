import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { InventoryModal } from "../../shared/components/InventoryModal";

type Recipient = { id:string; email:string; enabled:boolean; low_stock:boolean; delivery_reminder:boolean; overdue_digest:boolean; receipt_variance:boolean; version:number };
type Form = { email:string; enabled:boolean; lowStock:boolean; deliveryReminder:boolean; overdueDigest:boolean; receiptVariance:boolean };
type Request = Form & { operationId:string; recipientId:string; version:number|null; action:"save"|"remove" };
const empty:Form = {email:"",enabled:true,lowStock:false,deliveryReminder:false,overdueDigest:false,receiptVariance:false};
export function NotificationRecipientsPage() {
  const {language}=useI18n(); const text=(en:string,da:string)=>language === "da" ? da : en;
  const client=useMemo(()=>getSupabaseBrowserClient(),[]);
  const [recipients,setRecipients]=useState<Recipient[]>([]); const [editing,setEditing]=useState<Recipient|null>(null);
  const [form,setForm]=useState<Form>(empty); const [pending,setPending]=useState<Request|null>(null); const [attempted,setAttempted]=useState(false);
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  async function load() {
    const result=await client.rpc("list_inventory_recipients") as {data:Recipient[]|null;error:unknown};
    if(result.error || !result.data) throw new Error("load");setRecipients(result.data);
  }
  useEffect(()=>{void Promise.resolve().then(load).catch(()=>{setError("load");});},[]); // eslint-disable-line react-hooks/exhaustive-deps
  function edit(row:Recipient) {setEditing(row);setForm({email:row.email,enabled:row.enabled,lowStock:row.low_stock,deliveryReminder:row.delivery_reminder,overdueDigest:row.overdue_digest,receiptVariance:row.receipt_variance});setError("");}
  function review(action:"save"|"remove",row?:Recipient) {
    if(action === "save" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {setError("invalid");return;}
    setError("");setAttempted(false);setPending({...form,email:form.email.trim(),operationId:crypto.randomUUID(),recipientId:row?.id??editing?.id??crypto.randomUUID(),version:row?.version??editing?.version??null,action});
  }
  async function confirm() {
    if(!pending || busy) return;setBusy(true);setError("");setAttempted(true);
    try {
      const {error:failure}=await client.rpc("manage_inventory_recipient",{p_request:pending});
      if(failure?.message === "PRINTLAB_STALE_RECIPIENT") {setPending(null);setEditing(null);setForm(empty);await load();setError("stale");return;}
      if(failure?.code === "23505") {setPending(null);setError("duplicate");return;}
      if(failure) throw failure;
      setPending(null);setEditing(null);setForm(empty);await load();
    } catch {setError("uncertain");} finally {setBusy(false);}
  }
  const options:[keyof Omit<Form,"email">,string,string][]=[["enabled","Recipient enabled","Modtager aktiv"],["lowStock","Low stock","Lav lagerbeholdning"],["deliveryReminder","Expected delivery","Forventet levering"],["overdueDigest","Overdue delivery summary","Oversigt over forsinkede leveringer"],["receiptVariance","Receipt variance","Afvigelse ved modtagelse"]];
  const errorNotice = error ? <p role="alert">{error === "invalid" ? text("Enter a valid email address.","Indtast en gyldig e-mailadresse.") : error === "duplicate" ? text("This address is already registered.","Denne adresse er allerede registreret.") : error === "stale" ? text("The recipient changed. Review the current settings.","Modtageren er ændret. Gennemse de aktuelle indstillinger.") : error === "uncertain" ? text("The result is uncertain. Retry the same action.","Resultatet er usikkert. Prøv samme handling igen.") : text("Recipients could not be loaded.","Modtagere kunne ikke indlæses.")}</p> : null;
  const editor = !pending ? <div className="substrate-form action-panel"><h3>{editing ? text("Edit recipient","Redigér modtager") : text("Add recipient","Tilføj modtager")}</h3>
      <label><span>{text("Email address","E-mailadresse")}</span><input type="email" value={form.email} onChange={e=>{setForm({...form,email:e.target.value});}} /></label>
      {options.map(([key,en,da])=><label key={key}><input type="checkbox" checked={form[key]} onChange={e=>{setForm({...form,[key]:e.target.checked});}} /><span>{text(en,da)}</span></label>)}
      <button type="button" onClick={()=>{review("save");}}>{text("Review recipient","Gennemse modtager")}</button>{editing ? <button type="button" onClick={()=>{setEditing(null);setForm(empty);}}>{text("Cancel","Annullér")}</button> : null}
    </div> : <div className="substrate-form action-panel"><h3>{text("Confirm recipient change","Bekræft ændring af modtager")}</h3><p>{pending.action === "remove" ? text("Remove recipient","Fjern modtager") : text("Save recipient","Gem modtager")}: {pending.action === "remove" ? recipients.find(r=>r.id===pending.recipientId)?.email : pending.email}</p>{pending.action === "save" ? <ul>{options.filter(([key])=>pending[key]).map(([key,en,da])=><li key={key}>{text(en,da)}</li>)}</ul> : null}<button type="button" disabled={busy} onClick={()=>{void confirm();}}>{text("Confirm","Bekræft")}</button>{!attempted ? <button type="button" onClick={()=>{setPending(null);}}>{text("Back","Tilbage")}</button> : null}</div>;
  return <section className="inventory-page"><h2>{text("Notification recipients","Notifikationsmodtagere")}</h2><p>{text("Configure recipients and their inventory notifications. Email delivery is not yet enabled.","Konfigurér modtagere og deres lagernotifikationer. E-mailafsendelse er endnu ikke aktiveret.")}</p><Link to="/inventory/email-review">{text("Email delivery review","Gennemgang af e-maillevering")}</Link>
    {!editing ? errorNotice : null}
    {editing ? <InventoryModal title={text("Edit recipient","Redigér modtager")} busy={busy || (attempted && !!pending)} onClose={()=>{setEditing(null);setPending(null);setForm(empty);setError("");}}>{errorNotice}{editor}</InventoryModal> : editor}

    <h3>{text("Recipients","Modtagere")}</h3><ul>{recipients.map(row=><li key={row.id}>{row.email} · {row.enabled ? text("Enabled","Aktiv") : text("Disabled","Deaktiveret")} <button type="button" disabled={!!pending} onClick={()=>{edit(row);}}>{text("Edit","Redigér")}</button> <button type="button" disabled={!!pending} onClick={()=>{review("remove",row);}}>{text("Remove","Fjern")}</button></li>)}</ul>
  </section>;
}
