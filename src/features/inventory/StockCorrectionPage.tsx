import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { SupabaseInventoryAdapter, type SubstrateProduct } from "./infrastructure/supabaseInventoryAdapter";
import { CoatingAdapter, type CoatingProduct } from "./infrastructure/coatingAdhesiveAdapter";

type Target = { productId: string; groupId: string | null; label: string; count: number; unitValue: number; unit: string };
type Pending = { operation: string; target: Target; corrected: number; reason: string; note: string };
const reasons: [string, string, string][] = [["physical_count_correction","Physical count correction","Lageroptælling"],["missed_scan","Missed scan","Manglende scanning"],["damaged_discarded","Damaged/discarded","Beskadiget/kasseret"],["incorrect_receipt","Incorrect receipt","Forkert modtagelse"],["other","Other","Andet"]];
export function StockCorrectionPage() {
  const { language } = useI18n();
  const text = (en: string, da: string) => language === "da" ? da : en;
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [targets, setTargets] = useState<Target[]>([]);
  const [selected, setSelected] = useState("");
  const [count, setCount] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<Pending | null>(() => { try { const raw = sessionStorage.getItem("printlab.correction"); return raw ? JSON.parse(raw) as Pending : null; } catch { return null; } });
  const [attempted, setAttempted] = useState(() => { try { return sessionStorage.getItem("printlab.correction") !== null; } catch { return false; } });
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState(false);
  async function load() {
    const [substrates, coatings] = await Promise.all([new SupabaseInventoryAdapter(client).listSubstrateProducts(), new CoatingAdapter(client).list(false)]);
    setTargets([...substrates.flatMap((p: SubstrateProduct) => p.stockGroups.map(g => ({ productId: p.id, groupId: g.id, label: `${p.displayName} · ${String(p.widthMm)} mm · ${String(g.metresPerRoll)} m`, count: g.fullRollCount, unitValue: g.metresPerRoll, unit: "m" }))), ...coatings.filter((p: CoatingProduct) => p.fullContainerCount !== null).map(p => ({ productId: p.id, groupId: null, label: `${p.displayName} · ${String(p.kilogramsPerContainer)} kg`, count: p.fullContainerCount as number, unitValue: p.kilogramsPerContainer, unit: "kg" }))]);
  }
  useEffect(() => { void Promise.resolve().then(load).catch(() => { setError("load"); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const target = targets.find(t => (t.groupId ?? t.productId) === selected);
  function review() {
    const value = Number(count);
    if (!target || count.trim() === "" || !Number.isSafeInteger(value) || value < 0 || value === target.count || !reason || (reason === "other" && !note.trim())) { setError("invalid"); return; }
    setError(""); setPending({ operation: crypto.randomUUID(), target, corrected: value, reason, note: note.trim() });
  }
  async function confirm() {
    if (!pending || busy) return;
    setBusy(true); setError("");
    try {
      sessionStorage.setItem("printlab.correction", JSON.stringify(pending)); setAttempted(true);
      const { error: err } = await client.rpc("correct_inventory", { operation_id: pending.operation, product_id: pending.target.productId, stock_group_id: pending.target.groupId, expected_count: pending.target.count, corrected_count: pending.corrected, reason_code: pending.reason, reason_note: pending.note || null });
      if (err?.message === "PRINTLAB_STALE_STOCK" && (err.code === "P0001" || err.code === "40001")) { sessionStorage.removeItem("printlab.correction"); setPending(null); setAttempted(false); setSelected(""); setCount(""); await load(); setError("stale"); return; }
      if (err) throw err;
      sessionStorage.removeItem("printlab.correction"); setPending(null); setAttempted(false); setSelected(""); setCount(""); setReason(""); setNote(""); setNotice(true); await load();
    } catch { setError("uncertain"); } finally { setBusy(false); }
  }
  return <section className="inventory-page"><h2>{text("Correct stock", "Korrigér lager")}</h2>
    {notice ? <p role="status">{text("Correction saved.", "Korrektionen er gemt.")}</p> : null}
    {error ? <p role="alert">{error === "uncertain" ? text("The correction could not be confirmed. Retry the same correction; it may already have succeeded. If stock changed, reload before starting a new correction.", "Korrektionen kunne ikke bekræftes. Prøv samme korrektion igen; den kan allerede være gennemført. Indlæs igen, hvis lageret er ændret.") : error === "stale" ? text("Stock changed. Review the updated stock before correcting it.", "Lageret er ændret. Gennemse det opdaterede lager før korrektion.") : error === "load" ? text("Stock could not be loaded.", "Lageret kunne ikke indlæses.") : text("Select stock, a different non-negative whole quantity, and a reason. Other requires a note.", "Vælg lager, et andet ikke-negativt helt antal og en årsag. Andet kræver en note.")}</p> : null}
    {!pending ? <div className="substrate-form"><label><span>{text("Product and stock group", "Produkt og lagergruppe")}</span><select value={selected} onChange={e => { setSelected(e.target.value); }}><option value="">{text("Select", "Vælg")}</option>{targets.map(t => <option key={t.groupId ?? t.productId} value={t.groupId ?? t.productId}>{t.label} · {t.count}</option>)}</select></label>
      {target ? <p>{text("Current count", "Nuværende antal")}: {target.count}</p> : null}
      <label><span>{text("Corrected count", "Korrigeret antal")}</span><input type="number" min="0" step="1" value={count} onChange={e => { setCount(e.target.value); }} /></label>
      <label><span>{text("Reason", "Årsag")}</span><select value={reason} onChange={e => { setReason(e.target.value); }}><option value="">{text("Select", "Vælg")}</option>{reasons.map(([value,en,da]) => <option key={value} value={value}>{text(en,da)}</option>)}</select></label>
      <label><span>{text("Note", "Note")}</span><textarea value={note} onChange={e => { setNote(e.target.value); }} /></label><button type="button" onClick={review}>{text("Review correction", "Gennemse korrektion")}</button></div> : <div className="substrate-form"><h3>{pending.target.label}</h3><p>{pending.target.count} → {pending.corrected} ({pending.corrected - pending.target.count})</p><p>{text("Stock change", "Lagerændring")}: {(pending.corrected - pending.target.count) * pending.target.unitValue} {pending.target.unit}</p><p>{(() => { const label = reasons.find(([code]) => code === pending.reason); return label ? text(label[1], label[2]) : pending.reason; })()}{pending.note ? `: ${pending.note}` : ""}</p><button type="button" disabled={busy} onClick={() => { void confirm(); }}>{text("Confirm correction", "Bekræft korrektion")}</button>{!attempted ? <button type="button" onClick={() => { setPending(null); }}>{text("Back", "Tilbage")}</button> : null}</div>}
  </section>;
}
