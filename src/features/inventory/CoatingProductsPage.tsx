import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { Link } from "react-router-dom";
import { ReceiveForm } from "./ReceiveForm";
import { PickForm } from "./PickForm";
import { useI18n } from "../../shared/i18n/I18nContext";
import { InventoryModal } from "../../shared/components/InventoryModal";
import { CoatingAdapter, type CoatingProduct, type CoatingProvider } from "./infrastructure/coatingAdhesiveAdapter";

const blank = { id: "", version: 0, displayName: "", location: "", lowStockCount: 0, kilogramsPerContainer: 0, archived: false, fullContainerCount: null };
export function CoatingProductsPage({ manage = false, adapter: provided }: { readonly manage?: boolean; readonly adapter?: CoatingProvider }) {
  const { t } = useI18n();
  const adapter = useMemo(() => { try { return provided ?? new CoatingAdapter(); } catch { return null; } }, [provided]);
  const [products, setProducts] = useState<CoatingProduct[]>([]);
  const [loading, setLoading] = useState(Boolean(adapter));
  const [error, setError] = useState(!adapter);
  const [form, setForm] = useState<CoatingProduct | null>(null);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [receiving, setReceiving] = useState<CoatingProduct | null>(null);
  const [picking, setPicking] = useState<CoatingProduct | null>(null);
  const [movementOpener, setMovementOpener] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!adapter) return;
    let active = true;
    void adapter.list(manage).then((rows) => { if (active) setProducts(rows); })
      .catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [adapter, manage]);
  async function refresh() {
    if (!adapter) return;
    setProducts(await adapter.list(manage));
  }
  async function save(event: SyntheticEvent<HTMLFormElement, SubmitEvent>) {
    event.preventDefault();
    if (!adapter || !form) return;
    setSaving(true); setError(false);
    try { await adapter.save(form); setForm(null); await refresh(); } catch { setError(true); } finally { setSaving(false); }
  }
  async function archive(product: CoatingProduct) {
    if (!adapter) return;
    setError(false);
    try { await adapter.archive(product); await refresh(); } catch { setError(true); }
  }
  return <section className="inventory-page">
    <header className="inventory-heading"><div><p className="eyebrow">{t("inventory.eyebrow")}</p>
      <h2>{t(manage ? "coating.settings" : "coating.title")}</h2><p>{t("coating.lead")}</p></div>
      {manage ? <button className="primary-action" type="button" onClick={() => { setForm({ ...blank }); }}>{t("coating.add")}</button>
        : <Link className="inventory-settings-link" to="/inventory/coatings/settings">{t("coating.openSettings")}</Link>}</header>
    {error && !form ? <p className="form-error" role="alert">{t("coating.error")}</p> : null}
    {!manage ? <Link to="/inventory/history">{t("history.title")}</Link> : null}
    {loading ? <p role="status">{t("coating.loading")}</p> : null}
    <label className="access-form"><span>{t("coating.search")}</span><input type="search" value={search} onChange={(e) => { setSearch(e.target.value); }} /></label>
    <div className="substrate-grid">{products.filter((p) => p.displayName.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).map((p) =>
      <article className="substrate-card" key={p.id}><h3>{p.displayName}</h3>{p.archived ? <span className="status-chip">{t("inventory.inactive")}</span> : null}
        <dl><div><dt>{t("inventory.location")}</dt><dd>{p.location}</dd></div><div><dt>{t("coating.weight")}</dt><dd>{p.kilogramsPerContainer} kg</dd></div>
        <div><dt>{t("coating.lowStock")}</dt><dd>{p.lowStockCount}</dd></div>
        <div><dt>{t("stock.containers")}</dt><dd>{p.fullContainerCount ?? t("stock.notRecorded")}</dd></div></dl>
        {p.fullContainerCount !== null ? <><p>{t("stock.totalWeight")}: {Number((p.fullContainerCount * p.kilogramsPerContainer).toFixed(3))} kg</p>
          {p.fullContainerCount <= p.lowStockCount ? <p role="status">⚠ {t("stock.low")}</p> : null}</> : null}
        {manage ? <div className="inventory-actions"><button type="button" onClick={() => { setForm({ ...p }); }}>{t("inventory.edit")}</button>
          <button type="button" onClick={() => { void archive(p); }}>{t(p.archived ? "inventory.restore" : "inventory.archive")}</button></div> : <div className="inventory-actions"><button type="button" disabled={receiving !== null || picking !== null || p.fullContainerCount === null} onClick={(event) => { setMovementOpener(event.currentTarget); setReceiving(p); }}>{t("receive.action")}</button><button type="button" disabled={receiving !== null || picking !== null || !p.fullContainerCount} onClick={(event) => { setMovementOpener(event.currentTarget); setPicking(p); }}>{t("pick.action")}</button><Link to={`/inventory/qr?product=${encodeURIComponent(p.id)}`}>QR</Link></div>}</article>)}</div>
    {receiving ? <ReceiveForm modal returnFocus={movementOpener} productId={receiving.id} name={receiving.displayName} location={receiving.location} kind="coating_adhesive" weight={receiving.kilogramsPerContainer} onClose={() => { setReceiving(null); }} onComplete={() => { setReceiving(null); void refresh().catch(() => { setError(true); }); }} /> : null}
    {picking ? <PickForm modal returnFocus={movementOpener} productId={picking.id} name={picking.displayName} location={picking.location} weight={picking.kilogramsPerContainer} onClose={() => { setPicking(null); }} onComplete={() => { setPicking(null); void refresh().catch(() => { setError(true); }); }} /> : null}
    {form ? <InventoryModal title={t(form.id ? "coating.edit" : "coating.add")} busy={saving} onClose={() => { setForm(null); }}><form className="substrate-form" onSubmit={(e) => { void save(e); }}><div className="substrate-form-heading"><h3>{t(form.id ? "coating.edit" : "coating.add")}</h3>
      <button type="button" disabled={saving} onClick={() => { setForm(null); }}>{t("inventory.cancel")}</button></div>
      {error ? <p className="form-error" role="alert">{t("coating.error")}</p> : null}
      <div className="substrate-form-grid">
        <label><span>{t("inventory.displayName")}</span><input required value={form.displayName} onChange={(e) => { setForm({ ...form, displayName: e.target.value }); }} /></label>
        <label><span>{t("inventory.location")}</span><input required value={form.location} onChange={(e) => { setForm({ ...form, location: e.target.value }); }} /></label>
        <label><span>{t("coating.weight")}</span><input required type="number" min="0.001" step="0.001" readOnly={Boolean(form.id)} value={form.kilogramsPerContainer || ""} onChange={(e) => { setForm({ ...form, kilogramsPerContainer: Number(e.target.value) }); }} /></label>
        <label><span>{t("coating.lowStock")}</span><input required type="number" min="0" step="1" value={form.lowStockCount} onChange={(e) => { setForm({ ...form, lowStockCount: Number(e.target.value) }); }} /></label>
      </div><button className="primary-action" disabled={saving} type="submit">{t(saving ? "inventory.saving" : "inventory.save")}</button></form></InventoryModal> : null}
  </section>;
}
