import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";

type Product = { id: string; display_name: string; product_kind: string; substrate_specifications: { width_mm: number } | { width_mm: number }[] | null };
type ReceiptDetail = { order_id: string | null; ordered_count: number | null; ordered_metres_per_roll: number | null; remaining_before: number | null };
type Movement = { id: number; occurred_at: string; product_id: string; movement_type: string; item_count_delta: number; before_count: number; after_count: number; metres_per_roll: number | null; metre_delta: number | null; kilogram_delta: number | null; reason_code: string | null; reason_note: string | null; actor_user_id: string | null; actor_context: string; inventory_receipts?: ReceiptDetail | null };
const pageSize = 20;

export function InventoryHistoryPage() {
  const { t, language } = useI18n();
  const client = useMemo(() => { try { return getSupabaseBrowserClient(); } catch { return null; } }, []);
  const [products, setProducts] = useState<Product[]>([]);
  const [rows, setRows] = useState<Movement[]>([]);
  const [actorNames, setActorNames] = useState<Record<number, string | null>>({});
  const [error, setError] = useState(!client);
  const [receiptDetailsUnavailable, setReceiptDetailsUnavailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [product, setProduct] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState("");
  const [reason, setReason] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => {
    if (!client) return;
    let active = true;
    void client.from("material_products").select("id,display_name,product_kind,substrate_specifications(width_mm)").order("display_name").then(({ data, error: err }) => {
      if (active) { if (err) setError(true); else setProducts(data); }
    });
    return () => { active = false; };
  }, [client]);
  useEffect(() => {
    if (!client) return;
    let active = true;
    const load = async () => {
      setLoading(true); setError(false);
      let query = client.from("inventory_movements").select("id,occurred_at,product_id,movement_type,item_count_delta,before_count,after_count,metres_per_roll,metre_delta,kilogram_delta,reason_code,reason_note,actor_user_id,actor_context,material_products!inner(product_kind)");
      if (product) query = query.eq("product_id", product);
      if (category) query = query.eq("material_products.product_kind", category);
      if (type) query = query.eq("movement_type", type);
      if (reason) query = query.eq("reason_code", reason);
      if (from) query = query.gte("occurred_at", new Date(from + "T00:00:00").toISOString());
      if (to) { const end = new Date(to + "T00:00:00"); end.setDate(end.getDate() + 1); query = query.lt("occurred_at", end.toISOString()); }
      const { data, error: err } = await query.order("occurred_at", { ascending: false }).order("id", { ascending: false }).range(page * pageSize, page * pageSize + pageSize);
      const pageRows: Movement[] = (data ?? []).slice(0, pageSize);
      const ids = pageRows.filter(row => row.actor_user_id !== null).map(row => row.id);
      const names = ids.length ? await client.rpc("inventory_history_actor_names", { movement_ids: ids }) : { data: [], error: null };
      const receiptResult = pageRows.length
        ? await client.from("inventory_receipts").select("movement_id,order_id,ordered_count,ordered_metres_per_roll,remaining_before").in("movement_id", pageRows.map(row => row.id))
        : { data: [], error: null };
      if (active) {
        setError(Boolean(err || names.error));
        setReceiptDetailsUnavailable(Boolean(receiptResult.error));
        const receipts = new Map(((receiptResult.data ?? []) as (ReceiptDetail & { movement_id: number })[]).map(receipt => [receipt.movement_id, receipt]));
        setRows(pageRows.map(row => ({ ...row, inventory_receipts: receipts.get(row.id) ?? null })));
        const nameRows = (names.data ?? []) as { movement_id: number; display_name: string | null }[];
        setActorNames(Object.fromEntries(nameRows.map(name => [name.movement_id, name.display_name])));
        setMore((data ?? []).length > pageSize); setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [client, product, category, type, reason, from, to, page]);
  const reset = (setter: (value: string) => void, value: string) => { setter(value); setPage(0); };
  const label = (p: Product) => { const s = Array.isArray(p.substrate_specifications) ? p.substrate_specifications[0] : p.substrate_specifications; return p.display_name + (s ? ` · ${String(s.width_mm)} mm` : ""); };
  const choice = (en: string, da: string) => language === "da" ? da : en;
  const typeLabels: Record<string, string> = { opening: choice("Opening", "Åbning"), receive: choice("Receive", "Modtag"), pick: choice("Pick", "Pluk"), correction: choice("Correction", "Korrektion"), physical_count: choice("Physical count", "Lageroptælling") };
  const reasonLabels: Record<string, string> = { physical_count_correction: choice("Physical count correction", "Lageroptælling"), missed_scan: choice("Missed scan", "Manglende scanning"), damaged_discarded: choice("Damaged/discarded", "Beskadiget/kasseret"), incorrect_receipt: choice("Incorrect receipt", "Forkert modtagelse"), other: choice("Other", "Andet") };
  const actorLabels: Record<string, string> = { named_user: choice("Named user", "Navngiven bruger"), shared_workstation: choice("Shared workstation", "Delt arbejdsstation"), system: "System", import: "Import" };
  const exportFilters = new URLSearchParams({ product, category, type, reason, from, to });
  return <section className="inventory-page"><h2>{t("history.title")}</h2><a href="#/inventory/legacy-history">{choice("Legacy history archive", "Arkiv for historik")}</a>{" · "}<a href="#/inventory/offline">{choice("Offline movements", "Offline lagerbevægelser")}</a>{" · "}<a href="#/inventory/scan">{choice("Scan material", "Scan materiale")}</a>{" · "}<a href="#/inventory/correction">{choice("Correct stock", "Korrigér lager")}</a>{" · "}<a href="#/inventory/count">{choice("Physical stock count", "Fysisk lageroptælling")}</a>{" · "}<a href="#/inventory/qr">{choice("Material QR labels", "QR-etiketter til materialer")}</a>
    {" · "}<a href={`#/inventory/history/export?${exportFilters.toString()}`}>{choice("Export history CSV", "Eksportér historik som CSV")}</a>
    <div className="substrate-form-grid">
      <label><span>{t("history.searchProduct")}</span><input type="search" value={productSearch} onChange={e => { setProductSearch(e.target.value); }} /></label>
      <label><span>{t("history.product")}</span><select value={product} onChange={e => { reset(setProduct, e.target.value); }}><option value="">{t("history.all")}</option>{products.filter(p => p.id === product || label(p).toLocaleLowerCase().includes(productSearch.trim().toLocaleLowerCase())).map(p => <option key={p.id} value={p.id}>{label(p)}</option>)}</select></label>
      <label><span>{t("history.category")}</span><select value={category} onChange={e => { reset(setCategory, e.target.value); }}><option value="">{t("history.all")}</option><option value="substrate">{choice("Substrates", "Substrater")}</option><option value="coating_adhesive">{choice("Coatings and adhesives", "Lak og lim")}</option></select></label>
      <label><span>{t("history.type")}</span><select value={type} onChange={e => { reset(setType, e.target.value); }}><option value="">{t("history.all")}</option>{["opening", "receive", "pick", "correction", "physical_count"].map((v, i) => <option key={v} value={v}>{(language === "da" ? ["Åbning", "Modtag", "Pluk", "Korrektion", "Lageroptælling"] : ["Opening", "Receive", "Pick", "Correction", "Physical count"])[i]}</option>)}</select></label>
      <label><span>{t("history.reason")}</span><select value={reason} onChange={e => { reset(setReason, e.target.value); }}><option value="">{t("history.all")}</option>{["physical_count_correction", "missed_scan", "damaged_discarded", "incorrect_receipt", "other"].map((v, i) => <option key={v} value={v}>{(language === "da" ? ["Lageroptælling", "Manglende scanning", "Beskadiget/kasseret", "Forkert modtagelse", "Andet"] : ["Physical count correction", "Missed scan", "Damaged/discarded", "Incorrect receipt", "Other"])[i]}</option>)}</select></label>
      <label><span>{t("history.from")}</span><input type="date" value={from} onChange={e => { reset(setFrom, e.target.value); }} /></label>
      <label><span>{t("history.to")}</span><input type="date" value={to} onChange={e => { reset(setTo, e.target.value); }} /></label>
    </div>
    {error ? <p role="alert">{t("history.error")}</p> : null}
    {receiptDetailsUnavailable ? <p role="status">{t("history.receiptDetailsUnavailable")}</p> : null}
    {loading ? <p role="status">{t("history.loading")}</p> : null}
    {!loading && !error && rows.length === 0 ? <p>{t("history.empty")}</p> : null}
    <div className="substrate-grid">{rows.map(row => <article className="substrate-card" key={row.id}>
      <h3>{products.filter(p => p.id === row.product_id).map(label)[0] ?? row.product_id}</h3>
      <p>{new Date(row.occurred_at).toLocaleString(language === "da" ? "da-DK" : "en-GB")} · {typeLabels[row.movement_type] ?? row.movement_type}</p>
      <p>{products.find(p => p.id === row.product_id)?.product_kind === "substrate" ? choice("Substrates", "Substrater") : choice("Coatings and adhesives", "Lak og lim")}</p>
      <p>{row.before_count} → {row.after_count} ({row.item_count_delta > 0 ? "+" : ""}{row.item_count_delta})</p>
      {row.metres_per_roll !== null ? <p>{row.metres_per_roll} m × {t("stock.rolls")}</p> : null}
      {row.metre_delta !== null ? <p>{row.metre_delta} m</p> : null}{row.kilogram_delta !== null ? <p>{row.kilogram_delta} kg</p> : null}
      {row.inventory_receipts?.order_id ? <p>{choice("Order", "Ordre")}: {row.inventory_receipts.order_id} · {choice("Ordered", "Bestilt")}: {row.inventory_receipts.ordered_count}{row.inventory_receipts.ordered_metres_per_roll !== null ? ` × ${String(row.inventory_receipts.ordered_metres_per_roll)} m` : ""} · {choice("Remaining before receipt", "Resterende før modtagelse")}: {row.inventory_receipts.remaining_before}</p> : null}
      {row.reason_code ? <p>{reasonLabels[row.reason_code] ?? row.reason_code}{row.reason_note ? `: ${row.reason_note}` : ""}</p> : null}
      <p>{actorLabels[row.actor_context] ?? row.actor_context}{row.actor_user_id ? ` · ${actorNames[row.id] ?? t("history.actorUnavailable")}` : ""}</p>
    </article>)}</div>
    <div className="inventory-actions"><button type="button" disabled={page === 0 || loading} onClick={() => { setPage(page - 1); }}>{t("history.previous")}</button><span>{page + 1}</span><button type="button" disabled={!more || loading} onClick={() => { setPage(page + 1); }}>{t("history.next")}</button></div>
  </section>;
}
