import { Fragment,useEffect,useMemo,useRef,useState } from "react";
import { Link } from "react-router-dom";
import { ProtectedAccessGate } from "../access/ProtectedAccessGate";
import { CriticalIncidentSummary } from "../access/CriticalIncidentSummary";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { attentionItems,copenhagenDate,type DashboardSnapshot,type DashboardVariance } from "./dashboardModel";

export function FoundationPage() {
  const {language}=useI18n();const text=(en:string,da:string)=>language === "da" ? da : en;
  const client=useMemo(()=>{try{return getSupabaseBrowserClient();}catch{return null;}},[]);
  const [snapshot,setSnapshot]=useState<DashboardSnapshot|null>(null);const [stale,setStale]=useState(false);const [loading,setLoading]=useState(true);const [filter,setFilter]=useState<"all"|"urgent"|"attention"|"handled">("all");
  const [selected,setSelected]=useState<DashboardVariance|null>(null);const [note,setNote]=useState("");const [reviewError,setReviewError]=useState(false);const [working,setWorking]=useState(false);const sequence=useRef(0);
  async function refresh(){
    const request=++sequence.current;
    if(!client || !navigator.onLine){setStale(true);setLoading(false);return;}
    setStale(true);
    try {const session=await client.auth.getSession();if(!session.data.session) throw new Error("session");const response=await client.rpc("inventory_dashboard_snapshot") as {data:DashboardSnapshot|null;error:unknown};if(response.error || !response.data) throw new Error("refresh");if(request===sequence.current){setSnapshot(response.data);setStale(false);}}
    catch {if(request===sequence.current)setStale(true);} finally {if(request===sequence.current)setLoading(false);}
  }
  useEffect(()=>{
    const activeSequence=sequence;
    const update=()=>{if(document.visibilityState === "visible") void refresh();};const offline=()=>{sequence.current++;setStale(true);};
    void Promise.resolve().then(refresh);const timer=window.setInterval(update,60000);
    window.addEventListener("focus",update);window.addEventListener("online",update);window.addEventListener("offline",offline);document.addEventListener("visibilitychange",update);
    return ()=>{activeSequence.current++;window.clearInterval(timer);window.removeEventListener("focus",update);window.removeEventListener("online",update);window.removeEventListener("offline",offline);document.removeEventListener("visibilitychange",update);};
  },[]); // eslint-disable-line react-hooks/exhaustive-deps
  async function review(){
    if(!client || !selected || working) return;setWorking(true);setReviewError(false);
    try {const response=await client.rpc("review_receipt_variance",{p_movement_id:selected.id,p_note:note.trim() || null}) as {data:boolean|null;error:unknown};if(response.error || !response.data) throw new Error("review");setSelected(null);setNote("");await refresh();}
    catch {setReviewError(true);} finally {setWorking(false);}
  }
  const items=snapshot ? attentionItems(snapshot) : [];
  const counts={urgent:items.filter(i=>i.priority==="urgent").length,attention:items.filter(i=>i.priority==="attention").length,handled:items.filter(i=>i.priority==="handled").length};
  const names={urgent:text("Urgent","Haster"),attention:text("Needs attention","Kræver opmærksomhed"),handled:text("Being handled","Under behandling")};
  const incomplete=snapshot?.products.some(p=>p.stock===null) ?? false;
  const clock=(value:string)=>new Intl.DateTimeFormat(language === "da" ? "da-DK":"en-GB",{timeZone:"Europe/Copenhagen",dateStyle:"medium",timeStyle:"short"}).format(new Date(value));
  const productName=(id:string)=>{const product=snapshot?.products.find(p=>p.id===id);return product ? `${product.name}${product.width !== null ? ` · ${String(product.width)} mm`:""}` : id;};
  const overdueDays=(expected:string,current:string)=>Math.round((Date.parse(`${current}T00:00:00Z`)-Date.parse(`${expected}T00:00:00Z`))/86400000);
  const visible=items.filter(item=>filter==="all" || item.priority===filter);
  const shortcuts=<><h3>{text("Workflow shortcuts","Genveje")}</h3><div className="inventory-actions"><Link to="/inventory/scan">{text("Scan material","Scan materiale")}</Link><Link to="/inventory/substrates">{text("Receive delivery","Modtag levering")}</Link><Link to="/inventory/coatings">{text("Coatings and adhesives","Lak og lim")}</Link><Link to="/inventory/orders">{text("Orders","Ordrer")}</Link></div></>;
  return <section className="inventory-page dashboard" aria-labelledby="dashboard-title"><h2 id="dashboard-title">{text("Operational attention","Driftsoversigt")}</h2><CriticalIncidentSummary /><button type="button" onClick={()=>{void refresh();}}>{text("Refresh","Opdatér")}</button>
    {snapshot ? <p>{text("Last successful update","Sidst opdateret")}: {clock(snapshot.serverTime)} · Europe/Copenhagen</p> : null}
    {stale ? <p role="alert">{text("Data may be out of date. Reconnect and refresh before relying on it.","Data kan være forældede. Genopret forbindelsen og opdatér før brug.")}</p> : loading ? <p role="status">{text("Loading current data…","Indlæser aktuelle data…")}</p> : null}
    {snapshot ? <><div className="dashboard-counters">{(["urgent","attention","handled"] as const).map(key=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>{setFilter(filter===key?"all":key);}}>{names[key]}: {counts[key]}</button>)}</div>
      {incomplete ? <p role="status">{text("Some stock has not been recorded; an all-clear cannot be confirmed.","Noget lager er ikke registreret; en status uden opmærksomhedspunkter kan ikke bekræftes.")}</p> : null}
      {!items.length && !stale && !incomplete ? <p role="status">{text("No items require attention","Ingen punkter kræver opmærksomhed")}</p> : null}
      <div className="dashboard-attention">{visible.map((item,index)=><Fragment key={item.key}>{item.priority==="handled" && !visible.slice(0,index).some(previous=>previous.priority==="handled") ? shortcuts : null}<article className="substrate-card"><h3>{item.priority==="urgent" ? "⚠" : item.priority==="attention" ? "●" : "✓"} {names[item.priority]} · {item.product ? productName(item.product.id) : item.variance?.productName ?? item.order?.productName ?? text("Product unavailable","Produkt ikke tilgængeligt")}{!item.product && (item.variance?.width ?? item.order?.width) ? ` · ${String(item.variance?.width ?? item.order?.width)} mm` : ""}</h3>
        {item.kind==="stock" && item.product ? <><p>{text("Available full items","Tilgængelige hele enheder")}: {item.product.stock} · {text("Low-stock threshold","Minimumsgrænse")}: {item.product.threshold}</p>{item.order ? <p>{text("Order in progress","Ordre under behandling")}: {item.order.count-item.order.received} · {text("Expected","Forventet")}: {item.order.expected}</p> : null}<Link to={item.order ? `/inventory/orders?order=${encodeURIComponent(item.order.id)}` : item.product.kind==="substrate" ? "/inventory/substrates" : "/inventory/coatings"}>{item.order ? text("View order","Se ordre") : text("View inventory","Se lager")}</Link></> : null}
        {item.kind==="order" && item.order ? <><p>{item.order.expected<copenhagenDate(snapshot.serverTime) ? `${text("Overdue by","Forsinket med")} ${String(overdueDays(item.order.expected,copenhagenDate(snapshot.serverTime)))} ${text("days","dage")}` : text("Due today","Forfalder i dag")} · {item.order.expected} · {text("Remaining","Resterende")}: {item.order.count-item.order.received}</p><Link to={`/inventory/orders?order=${encodeURIComponent(item.order.id)}`}>{text("View order","Se ordre")}</Link></> : null}
        {item.kind==="variance" && item.variance ? <><p>{text("Receipt variance","Afvigelse ved modtagelse")}: {text("ordered remaining","resterende bestilt")} {item.variance.orderedCount}, {text("received","modtaget")} {item.variance.actualCount}{item.variance.orderedLength !== null ? ` · ${String(item.variance.orderedLength)} m → ${String(item.variance.actualLength)} m` : ""}</p><Link to="/inventory/history">{text("View receipt history","Se modtagelseshistorik")}</Link> <button type="button" onClick={()=>{setSelected(item.variance ?? null);setNote("");}}>{text("Review variance","Gennemse afvigelse")}</button></> : null}
      </article></Fragment>)}</div>
      {selected ? <ProtectedAccessGate permissionCode="inventory.orders_manage"><div className="substrate-form"><h3>{text("Review receipt variance","Gennemse modtagelsesafvigelse")}</h3><p>{text("This records review without changing stock.","Dette registrerer gennemgangen uden at ændre lageret.")}</p><label><span>{text("Optional note","Valgfri note")}</span><input value={note} onChange={e=>{setNote(e.target.value);}} /></label>{reviewError ? <p role="alert">{text("Review could not be confirmed. Refresh and retry.","Gennemgangen kunne ikke bekræftes. Opdatér og prøv igen.")}</p> : null}<button type="button" disabled={working} onClick={()=>{void review();}}>{text("Mark reviewed","Markér som gennemgået")}</button><button type="button" onClick={()=>{setSelected(null);}}>{text("Back","Tilbage")}</button></div></ProtectedAccessGate> : null}
      {!visible.some(item=>item.priority==="handled") ? shortcuts : null}
      <h3>{text("Recent activity","Seneste aktivitet")}</h3><ul>{snapshot.activity.map(a=><li key={`${a.action}:${String(a.id)}`}>{clock(a.occurred_at)} · {productName(a.product_id)} · {a.action} · {a.actor}</li>)}</ul><Link to="/inventory/history">{text("View full history","Se fuld historik")}</Link>
    </> : !loading ? <p><Link to="/sign-in">{text("Sign in to load current data","Log ind for at indlæse aktuelle data")}</Link></p> : null}
  </section>;
}
