import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { SupabaseInventoryAdapter } from "./infrastructure/supabaseInventoryAdapter";
import { CoatingAdapter } from "./infrastructure/coatingAdhesiveAdapter";

type Target = { productId: string; groupId: string | null; label: string; expected: number; unitValue: number; unit: string };
type CountRow = Target & { actual: number };
type Pending = { id: string; rows: CountRow[] };
export function StockCountPage() {
  const { language } = useI18n(); const text = (en: string, da: string) => language === "da" ? da : en;
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [targets, setTargets] = useState<Target[]>([]); const [values, setValues] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Pending | null>(() => { try { const raw=sessionStorage.getItem("printlab.stockCount"); return raw ? JSON.parse(raw) as Pending : null; } catch { return null; } });
  const [attempted, setAttempted] = useState(() => { try { return sessionStorage.getItem("printlab.stockCount") !== null; } catch { return false; } });
  const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const [success,setSuccess]=useState(false);
  async function load() {
    const [substrates,coatings]=await Promise.all([new SupabaseInventoryAdapter(client).listSubstrateProducts(),new CoatingAdapter(client).list(false)]);
    setTargets([...substrates.flatMap(p => p.stockGroups.map(g => ({productId:p.id,groupId:g.id,label:`${p.displayName} · ${String(p.widthMm)} mm · ${String(g.metresPerRoll)} m`,expected:g.fullRollCount,unitValue:g.metresPerRoll,unit:"m"}))),...coatings.filter(p => p.fullContainerCount !== null).map(p => ({productId:p.id,groupId:null,label:`${p.displayName} · ${String(p.kilogramsPerContainer)} kg`,expected:p.fullContainerCount as number,unitValue:p.kilogramsPerContainer,unit:"kg"}))]);
  }
  useEffect(() => { void Promise.resolve().then(load).catch(() => { setError("load"); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  function review() {
    const rows=targets.filter(t => (values[t.groupId ?? t.productId] ?? "").trim() !== "").map(t => ({...t,actual:Number(values[t.groupId ?? t.productId])}));
    if (!rows.length || rows.some(row => !Number.isSafeInteger(row.actual) || row.actual < 0)) { setError("invalid"); return; }
    setError(""); setSuccess(false); setPending({id:crypto.randomUUID(),rows});
  }
  async function confirm() {
    if (!pending || busy) return; setBusy(true); setError("");
    try {
      sessionStorage.setItem("printlab.stockCount",JSON.stringify(pending)); setAttempted(true);
      const {error:err}=await client.rpc("confirm_inventory_count",{count_id:pending.id,count_entries:pending.rows.map(row => ({product_id:row.productId,stock_group_id:row.groupId,expected_count:row.expected,actual_count:row.actual}))});
      if (err?.message === "PRINTLAB_STALE_STOCK" && (err.code === "P0001" || err.code === "40001")) { sessionStorage.removeItem("printlab.stockCount"); setPending(null); setAttempted(false); setValues({}); await load(); setError("stale"); return; }
      if (err) throw err;
      sessionStorage.removeItem("printlab.stockCount"); setPending(null); setAttempted(false); setValues({}); setSuccess(true); await load();
    } catch { setError("uncertain"); } finally { setBusy(false); }
  }
  return <section className="inventory-page"><h2>{text("Physical stock count","Fysisk lageroptælling")}</h2>
    <p>{text("Enter counts for the groups and containers included in this count. Blank rows are outside its scope.","Indtast antal for de grupper og beholdere, der indgår i optællingen. Tomme rækker er ikke med.")}</p>
    {success ? <p role="status">{text("Stock count saved.","Lageroptællingen er gemt.")}</p> : null}
    {error ? <p role="alert">{error === "load" ? text("Stock could not be loaded.","Lageret kunne ikke indlæses.") : error === "invalid" ? text("Enter at least one non-negative whole count.","Indtast mindst ét ikke-negativt helt antal.") : error === "stale" ? text("Stock changed during the count. Review the updated stock and count again.","Lageret blev ændret under optællingen. Gennemse det opdaterede lager, og tæl igen.") : text("The count could not be confirmed. Retry the same count; it may already have succeeded.","Optællingen kunne ikke bekræftes. Prøv samme optælling igen; den kan allerede være gennemført.")}</p> : null}
    {!pending ? <><div className="substrate-grid">{targets.map(t => {const key=t.groupId ?? t.productId; return <div className="substrate-card" key={key}><h3>{t.label}</h3><p>{text("Expected","Forventet")}: {t.expected}</p><label><span>{text("Physical count","Fysisk antal")} · {t.label}</span><input type="number" min="0" step="1" value={values[key] ?? ""} onChange={e => {setValues({...values,[key]:e.target.value});}} /></label></div>;})}</div><button type="button" onClick={review}>{text("Review count","Gennemse optælling")}</button></> : <div className="substrate-form"><h3>{text("Review count","Gennemse optælling")}</h3>{pending.rows.map(row => <p key={row.groupId ?? row.productId}>{row.label}: {row.expected} → {row.actual} ({row.actual-row.expected}) · {(row.actual-row.expected)*row.unitValue} {row.unit}</p>)}<button type="button" disabled={busy} onClick={() => {void confirm();}}>{text("Confirm count","Bekræft optælling")}</button>{!attempted ? <button type="button" onClick={() => {setPending(null);}}>{text("Back","Tilbage")}</button> : null}</div>}
  </section>;
}
