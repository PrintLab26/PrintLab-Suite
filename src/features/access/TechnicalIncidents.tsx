import { useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
type Incident = { id:string; environment:string; error_code:string; first_at:string; last_at:string; first_reference:string; last_reference:string; repeat_count:number; resolved_at:string|null };
const PAGE_SIZE = 50;
export function TechnicalIncidents() {
  const { language } = useI18n(); const text = (en:string, da:string) => language === "da" ? da : en;
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [open, setOpen] = useState<Incident[]>([]); const [resolved, setResolved] = useState<Incident[]>([]);
  const [openOffset, setOpenOffset] = useState(0); const [resolvedOffset, setResolvedOffset] = useState(0);
  const [selected, setSelected] = useState<Incident|null>(null); const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(false); const [updated, setUpdated] = useState<Date|null>(null);
  const sequence = useRef(0);
  async function load(openPage:number, resolvedPage:number) {
    const request = ++sequence.current;
    if (!navigator.onLine) { setError(true); return; }
    try {
      const [a,b] = await Promise.all([client.rpc("technical_incident_page", {p_resolved:false,p_offset:openPage,p_limit:PAGE_SIZE}),client.rpc("technical_incident_page", {p_resolved:true,p_offset:resolvedPage,p_limit:PAGE_SIZE})]);
      if (request !== sequence.current) return;
      if (a.error || b.error || !a.data || !b.data) throw new Error("load");
      setOpen(a.data as Incident[]); setResolved(b.data as Incident[]); setError(false); setUpdated(new Date());
    } catch { if (request === sequence.current) setError(true); }
  }
  useEffect(() => {
    const activeSequence = sequence;
    const update = () => { if (document.visibilityState === "visible") void load(openOffset,resolvedOffset); };
    const offline = () => { sequence.current++; setError(true); };
    void Promise.resolve().then(update); const timer=window.setInterval(update,60000);
    window.addEventListener("focus",update); window.addEventListener("online",update); window.addEventListener("offline",offline); document.addEventListener("visibilitychange",update);
    return () => { activeSequence.current++; window.clearInterval(timer); window.removeEventListener("focus",update); window.removeEventListener("online",update); window.removeEventListener("offline",offline); document.removeEventListener("visibilitychange",update); };
  }, [openOffset,resolvedOffset]); // eslint-disable-line react-hooks/exhaustive-deps
  async function resolve() {
    if (!selected || !confirmed || busy) return; setBusy(true); setError(false);
    try { const r=await client.rpc("resolve_technical_incident",{p_id:selected.id,p_reason:"confirmed_by_review"}); if(r.error || !r.data) throw new Error("resolve"); setSelected(null); setConfirmed(false); await load(openOffset,resolvedOffset); }
    catch { setError(true); } finally { setBusy(false); }
  }
  function list(items:Incident[], isResolved:boolean) { return <ul>{items.map(i=><li className="substrate-card" key={i.id}>
    <p>{i.error_code} · {i.environment} · {isResolved ? text("Resolved","Løst") : text("Open","Åben")}</p>
    <p>{text("First","Første")}: {i.first_at} · {text("Latest","Seneste")}: {i.last_at} · {text("Occurrences","Forekomster")}: {i.repeat_count}</p>
    <p>{text("References","Referencer")}: {i.first_reference} · {i.last_reference}</p>
    {!isResolved ? <button type="button" onClick={()=>{setSelected(i);setConfirmed(false);}}>{text("Review resolution","Gennemse løsning")}</button> : null}
  </li>)}</ul>; }
  return <section><h3>{text("Critical incidents","Kritiske hændelser")}</h3>
    <button type="button" onClick={()=>{void load(openOffset,resolvedOffset);}}>{text("Refresh incidents","Opdatér hændelser")}</button>
    {error ? <p role="alert">{text("Critical incident status unavailable. Reconnect and refresh.","Status for kritiske hændelser er ikke tilgængelig. Genopret forbindelsen og opdatér.")}</p> : null}
    {updated ? <p>{text("Last successful update","Sidst opdateret")}: {updated.toLocaleString(language === "da" ? "da-DK" : "en-GB")}</p> : null}
    <h4>{text("Open incidents","Åbne hændelser")}</h4>{list(open,false)}
    <button type="button" disabled={openOffset===0} onClick={()=> { setOpenOffset(Math.max(0,openOffset-PAGE_SIZE)); }}>{text("Previous open incidents","Forrige åbne hændelser")}</button>
    <button type="button" disabled={open.length<PAGE_SIZE} onClick={()=> { setOpenOffset(openOffset+PAGE_SIZE); }}>{text("Next open incidents","Næste åbne hændelser")}</button>
    <h4>{text("Resolved incidents","Løste hændelser")}</h4>{list(resolved,true)}
    <button type="button" disabled={resolvedOffset===0} onClick={()=> { setResolvedOffset(Math.max(0,resolvedOffset-PAGE_SIZE)); }}>{text("Previous resolved incidents","Forrige løste hændelser")}</button>
    <button type="button" disabled={resolved.length<PAGE_SIZE} onClick={()=> { setResolvedOffset(resolvedOffset+PAGE_SIZE); }}>{text("Next resolved incidents","Næste løste hændelser")}</button>
    {selected ? <div className="substrate-form"><p>{text("Confirm the incident is resolved based on evidence.","Bekræft at hændelsen er løst på baggrund af dokumentation.")}</p><label><input type="checkbox" checked={confirmed} onChange={e=>{setConfirmed(e.target.checked);}} /><span>{text("I confirmed resolution","Jeg har bekræftet løsningen")}</span></label><button type="button" disabled={busy || !confirmed} onClick={()=>{void resolve();}}>{text("Confirm resolution","Bekræft løsning")}</button><button type="button" onClick={()=>{setSelected(null);}}>{text("Back","Tilbage")}</button></div> : null}
  </section>;
}
