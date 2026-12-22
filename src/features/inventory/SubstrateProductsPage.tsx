import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { Link } from "react-router-dom";
import { ReceiveForm } from "./ReceiveForm";
import { PickForm } from "./PickForm";
import { useI18n } from "../../shared/i18n/I18nContext";
import { InventoryModal } from "../../shared/components/InventoryModal";
import { useHasPermission } from "../access/accountStatusContext";
import {
  InventoryError,
  SupabaseInventoryAdapter,
  type InventoryProvider,
  type SubstrateProduct,
} from "./infrastructure/supabaseInventoryAdapter";

interface ProductFormState {
  id: string;
  expectedVersion: string;
  displayName: string;
  supplierManufacturer: string;
  supplierProductCode: string;
  reportingGroup: string;
  storageLocation: string;
  lowStockCount: string;
  technicalNotes: string;
  widthMm: string;
  materialFamily: string;
  appearance: string;
  thicknessMicrometres: string;
  grammageGPerM2: string;
  treatmentSpecification: string;
  coreDiameterMm: string;
  faceMaterialCode: string;
  adhesiveCode: string;
  linerCode: string;
}

const emptyForm: ProductFormState = {
  id: "", expectedVersion: "", displayName: "", supplierManufacturer: "",
  supplierProductCode: "", reportingGroup: "", storageLocation: "",
  lowStockCount: "0", technicalNotes: "", widthMm: "", materialFamily: "",
  appearance: "", thicknessMicrometres: "", grammageGPerM2: "",
  treatmentSpecification: "", coreDiameterMm: "", faceMaterialCode: "",
  adhesiveCode: "", linerCode: "",
};

function formFromProduct(product: SubstrateProduct): ProductFormState {
  return {
    id: product.id,
    expectedVersion: String(product.version),
    displayName: product.displayName,
    supplierManufacturer: product.supplierManufacturer,
    supplierProductCode: product.supplierProductCode,
    reportingGroup: product.reportingGroup,
    storageLocation: product.storageLocation,
    lowStockCount: String(product.lowStockCount),
    technicalNotes: product.technicalNotes,
    widthMm: String(product.widthMm),
    materialFamily: product.materialFamily,
    appearance: product.appearance,
    thicknessMicrometres: product.thicknessMicrometres?.toString() ?? "",
    grammageGPerM2: product.grammageGPerM2?.toString() ?? "",
    treatmentSpecification: product.treatmentSpecification,
    coreDiameterMm: product.coreDiameterMm?.toString() ?? "",
    faceMaterialCode: product.faceMaterialCode,
    adhesiveCode: product.adhesiveCode,
    linerCode: product.linerCode,
  };
}

function optionalNumber(value: string): number | null {
  return value.trim() === "" ? null : Number(value);
}

export function SubstrateProductsPage({
  manage = false,
  adapter: providedAdapter,
}: {
  readonly manage?: boolean;
  readonly adapter?: InventoryProvider;
}) {
  const { t, language } = useI18n();
  const canManageProducts = useHasPermission("inventory.products_manage");
  const adapter = useMemo<InventoryProvider | null>(() => {
    if (providedAdapter) return providedAdapter;
    try { return new SupabaseInventoryAdapter(); } catch { return null; }
  }, [providedAdapter]);
  const [products, setProducts] = useState<readonly SubstrateProduct[]>([]);
  const [loading, setLoading] = useState(adapter !== null);
  const [error, setError] = useState<string | null>(adapter ? null : t("inventory.loadError"));
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [receiving, setReceiving] = useState<SubstrateProduct | null>(null);
  const [picking, setPicking] = useState<SubstrateProduct | null>(null);
  const [movementOpener, setMovementOpener] = useState<HTMLElement | null>(null);
  const visibleProducts = products.filter((product) =>
    [product.displayName, product.supplierManufacturer, product.supplierProductCode,
      product.reportingGroup, String(product.widthMm)].some((value) =>
      value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
    ),
  );

  async function loadProducts() {
    if (!adapter) return;
    setLoading(true);
    setError(null);
    try {
      setProducts(await adapter.listSubstrateProducts(manage));
    } catch {
      setError(t("inventory.loadError"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!adapter) return;
    let active = true;
    void adapter.listSubstrateProducts(manage).then((loadedProducts) => {
      if (active) setProducts(loadedProducts);
    }).catch(() => {
      if (active) setError(t("inventory.loadError"));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [adapter, manage, t]);

  function change(field: keyof ProductFormState, value: string) {
    setForm((current) => current ? { ...current, [field]: value } : current);
  }

  async function save(event: SyntheticEvent<HTMLFormElement, SubmitEvent>) {
    event.preventDefault();
    if (!adapter || !form) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await adapter.saveSubstrateProduct({
        id: form.id || undefined,
        expectedVersion: form.expectedVersion ? Number(form.expectedVersion) : undefined,
        displayName: form.displayName,
        supplierManufacturer: form.supplierManufacturer,
        supplierProductCode: form.supplierProductCode,
        reportingGroup: form.reportingGroup,
        storageLocation: form.storageLocation,
        lowStockCount: Number(form.lowStockCount),
        technicalNotes: form.technicalNotes,
        widthMm: Number(form.widthMm),
        materialFamily: form.materialFamily,
        appearance: form.appearance,
        thicknessMicrometres: optionalNumber(form.thicknessMicrometres),
        grammageGPerM2: optionalNumber(form.grammageGPerM2),
        treatmentSpecification: form.treatmentSpecification,
        coreDiameterMm: optionalNumber(form.coreDiameterMm),
        faceMaterialCode: form.faceMaterialCode,
        adhesiveCode: form.adhesiveCode,
        linerCode: form.linerCode,
      });
      setForm(null);
      setNotice(t("inventory.saved"));
      await loadProducts();
    } catch (caught) {
      setError(caught instanceof InventoryError && caught.code === "VERSION_CONFLICT"
        ? t("inventory.versionConflict") : t("inventory.saveError"));
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchived(product: SubstrateProduct) {
    if (!adapter) return;
    setError(null);
    setNotice(null);
    try {
      await adapter.setSubstrateProductArchived(product.id, product.version, !product.archived);
      setNotice(product.archived ? t("inventory.restored") : t("inventory.archived"));
      await loadProducts();
    } catch (caught) {
      setError(caught instanceof InventoryError && caught.code === "VERSION_CONFLICT"
        ? t("inventory.versionConflict") : t("inventory.saveError"));
    }
  }

  return (
    <section className="inventory-page" aria-labelledby="inventory-title">
      <header className="inventory-heading">
        <div>
          <p className="eyebrow">{t(manage ? "inventory.settingsEyebrow" : "inventory.eyebrow")}</p>
          <h2 id="inventory-title">{t(manage ? "inventory.settingsTitle" : "inventory.title")}</h2>
          <p>{t(manage ? "inventory.settingsLead" : "inventory.lead")}</p>
        </div>
        {manage ? (
          <button className="primary-action" type="button" onClick={() => { setForm({ ...emptyForm }); }}>
            {t("inventory.add")}
          </button>
        ) : canManageProducts ? (
          <Link className="inventory-settings-link" to="/inventory/substrates/settings">
            {t("inventory.openSettings")}
          </Link>
        ) : null}
      </header>

      {error && !form ? <p className="form-error" role="alert">{error}</p> : null}
      {!manage ? <Link to="/inventory/history">{t("history.title")}</Link> : null}
      {notice ? <p className="form-success" role="status">{notice}</p> : null}
      {loading ? <p role="status">{t("inventory.loading")}</p> : null}
      {!loading && !error && products.length === 0 ? <p>{t("inventory.empty")}</p> : null}
      <label className="access-form"><span>{t("inventory.search")}</span><input type="search" value={search} onChange={(event) => { setSearch(event.target.value); }} /></label>

      <div className="substrate-grid">
        {visibleProducts.map((product) => (
          <article className="substrate-card" key={product.id}>
            <div className="substrate-card-heading">
              <div>
                <h3>{product.displayName} · {product.widthMm} mm</h3>
                <p>{product.supplierManufacturer} · {product.supplierProductCode}</p>
              </div>
              {product.archived ? <span className="status-chip">{t("inventory.inactive")}</span> : null}
            </div>
            <dl>
              <div><dt>{t("inventory.location")}</dt><dd>{product.storageLocation}</dd></div>
              <div><dt>{t("inventory.lowStock")}</dt><dd>{product.lowStockCount}</dd></div>
              <div><dt>{t("inventory.family")}</dt><dd>{product.materialFamily || "—"}</dd></div>
              <div><dt>{t("inventory.appearance")}</dt><dd>{product.appearance || "—"}</dd></div>
            </dl>
            <h4>{t("stock.rollGroups")}</h4>
            {product.stockGroups.length ? <ul>{product.stockGroups.map((group) =>
              <li key={group.id}>{group.fullRollCount} {t("stock.rolls")} × {group.metresPerRoll} m</li>)}</ul>
              : <p>{t("stock.noGroups")}</p>}
            {product.stockGroups.length > 0 ? <>
              <p>{t("stock.totalRolls")}: {product.stockGroups.reduce((sum, group) => sum + group.fullRollCount, 0)}</p>
              <p>{t("stock.totalMetres")}: {product.stockGroups.reduce((sum, group) => sum + group.fullRollCount * group.metresPerRoll, 0)} m</p>
              <p>{t("stock.totalArea")}: {Number((product.stockGroups.reduce((sum, group) => sum + group.fullRollCount * group.metresPerRoll, 0) * product.widthMm / 1000).toFixed(6))} m²</p>
              {product.stockGroups.reduce((sum, group) => sum + group.fullRollCount, 0) <= product.lowStockCount ? <p role="status">⚠ {t("stock.low")}</p> : null}
            </> : null}
            {manage ? <div className="inventory-actions">
              <button type="button" onClick={() => { setForm(formFromProduct(product)); }}>{t("inventory.edit")}</button>
              <button type="button" onClick={() => { void toggleArchived(product); }}>
                {t(product.archived ? "inventory.restore" : "inventory.archive")}
              </button>
            </div> : <div className="inventory-actions"><button type="button" disabled={receiving !== null || picking !== null} onClick={(event) => { setMovementOpener(event.currentTarget); setReceiving(product); }}>{t("receive.action")}</button><button type="button" disabled={receiving !== null || picking !== null || !product.stockGroups.some(group => group.fullRollCount > 0)} onClick={(event) => { setMovementOpener(event.currentTarget); setPicking(product); }}>{t("pick.action")}</button><Link to={`/inventory/orders?product=${encodeURIComponent(product.id)}`}>{language === "da" ? "Registrér ordre" : "Register order"}</Link><Link to={`/inventory/qr?product=${encodeURIComponent(product.id)}`}>QR</Link></div>}
          </article>
        ))}
      </div>

      {receiving ? <ReceiveForm modal returnFocus={movementOpener} productId={receiving.id} name={`${receiving.displayName} · ${String(receiving.widthMm)} mm`} location={receiving.storageLocation} kind="substrate" stockLengths={receiving.stockGroups.map(group => group.metresPerRoll)} onClose={() => { setReceiving(null); }} onComplete={() => { setReceiving(null); void loadProducts(); }} /> : null}
      {picking ? <PickForm modal returnFocus={movementOpener} productId={picking.id} name={`${picking.displayName} · ${String(picking.widthMm)} mm`} location={picking.storageLocation} groups={picking.stockGroups} onClose={() => { setPicking(null); }} onComplete={() => { setPicking(null); void loadProducts(); }} /> : null}

      {form ? <InventoryModal title={t(form.id ? "inventory.editTitle" : "inventory.addTitle")} busy={saving} onClose={() => { setForm(null); }}><form className="substrate-form" onSubmit={(event) => { void save(event); }}>
        <div className="substrate-form-heading">
          <h3>{t(form.id ? "inventory.editTitle" : "inventory.addTitle")}</h3>
          <button type="button" disabled={saving} onClick={() => { setForm(null); }}>{t("inventory.cancel")}</button>
        </div>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="substrate-form-grid">
          <label><span>{t("inventory.displayName")}</span><input required value={form.displayName} onChange={(e) => { change("displayName", e.target.value); }} /></label>
          <label><span>{t("inventory.widthMm")}</span><input required readOnly={Boolean(form.id)} min="0.001" step="0.001" type="number" value={form.widthMm} onChange={(e) => { change("widthMm", e.target.value); }} /></label>
          <label><span>{t("inventory.supplier")}</span><input required value={form.supplierManufacturer} onChange={(e) => { change("supplierManufacturer", e.target.value); }} /></label>
          <label><span>{t("inventory.supplierCode")}</span><input required value={form.supplierProductCode} onChange={(e) => { change("supplierProductCode", e.target.value); }} /></label>
          <label><span>{t("inventory.reportingGroup")}</span><input value={form.reportingGroup} onChange={(e) => { change("reportingGroup", e.target.value); }} /></label>
          <label><span>{t("inventory.location")}</span><input required value={form.storageLocation} onChange={(e) => { change("storageLocation", e.target.value); }} /></label>
          <label><span>{t("inventory.lowStock")}</span><input required min="0" step="1" type="number" value={form.lowStockCount} onChange={(e) => { change("lowStockCount", e.target.value); }} /></label>
          <label><span>{t("inventory.family")}</span><input value={form.materialFamily} onChange={(e) => { change("materialFamily", e.target.value); }} /></label>
          <label><span>{t("inventory.appearance")}</span><input value={form.appearance} onChange={(e) => { change("appearance", e.target.value); }} /></label>
          <label><span>{t("inventory.thickness")}</span><input min="0.001" step="0.001" type="number" value={form.thicknessMicrometres} onChange={(e) => { change("thicknessMicrometres", e.target.value); }} /></label>
          <label><span>{t("inventory.grammage")}</span><input min="0.001" step="0.001" type="number" value={form.grammageGPerM2} onChange={(e) => { change("grammageGPerM2", e.target.value); }} /></label>
          <label><span>{t("inventory.coreDiameter")}</span><input min="0.001" step="0.001" type="number" value={form.coreDiameterMm} onChange={(e) => { change("coreDiameterMm", e.target.value); }} /></label>
          <label><span>{t("inventory.treatment")}</span><input value={form.treatmentSpecification} onChange={(e) => { change("treatmentSpecification", e.target.value); }} /></label>
          <label><span>{t("inventory.faceCode")}</span><input value={form.faceMaterialCode} onChange={(e) => { change("faceMaterialCode", e.target.value); }} /></label>
          <label><span>{t("inventory.adhesiveCode")}</span><input value={form.adhesiveCode} onChange={(e) => { change("adhesiveCode", e.target.value); }} /></label>
          <label><span>{t("inventory.linerCode")}</span><input value={form.linerCode} onChange={(e) => { change("linerCode", e.target.value); }} /></label>
          <label className="substrate-form-wide"><span>{t("inventory.notes")}</span><textarea rows={3} value={form.technicalNotes} onChange={(e) => { change("technicalNotes", e.target.value); }} /></label>
        </div>
        <button className="primary-action" disabled={saving} type="submit">
          {saving ? t("inventory.saving") : t("inventory.save")}
        </button>
      </form></InventoryModal> : null}
    </section>
  );
}
