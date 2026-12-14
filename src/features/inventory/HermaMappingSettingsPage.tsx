import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { SupabaseInventoryAdapter, type SubstrateProduct } from "./infrastructure/supabaseInventoryAdapter";
import { isHermaEan13 } from "./hermaReceipt";

type Mapping = { barcode: string; default_product_id: string; is_active: boolean; version: number };
type WidthMapping = { barcode: string; product_id: string };

export function HermaMappingSettingsPage() {
  const { language } = useI18n(); const text = (en: string, da: string) => language === "da" ? da : en;
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [products, setProducts] = useState<readonly SubstrateProduct[]>([]); const [mappings, setMappings] = useState<Mapping[]>([]); const [widths, setWidths] = useState<WidthMapping[]>([]);
  const [barcode, setBarcode] = useState(""); const [selected, setSelected] = useState<string[]>([]); const [defaultId, setDefaultId] = useState("");
  const [active, setActive] = useState(true); const [version, setVersion] = useState<number | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(false); const [saved, setSaved] = useState(false);
  async function load() {
    const [available, mappingRows, widthRows] = await Promise.all([
      new SupabaseInventoryAdapter(client).listSubstrateProducts(),
      client.from("herma_product_mappings").select("barcode,default_product_id,is_active,version"),
      client.from("herma_product_mapping_widths").select("barcode,product_id"),
    ]);
    if (mappingRows.error || widthRows.error) throw new Error("mapping load");
    setProducts(available); setMappings((mappingRows.data as (Omit<Mapping, "version"> & { version: string | number })[]).map(item => ({ ...item, version: Number(item.version) })));
    setWidths(widthRows.data);
  }
  useEffect(() => { void Promise.resolve().then(load).catch(() => { setError(true); }); }, [client]); // eslint-disable-line react-hooks/exhaustive-deps
  function reset() { setBarcode(""); setSelected([]); setDefaultId(""); setActive(true); setVersion(null); }
  function edit(item: Mapping) {
    setBarcode(item.barcode); setSelected(widths.filter(width => width.barcode === item.barcode).map(width => width.product_id));
    setDefaultId(item.default_product_id); setActive(item.is_active); setVersion(item.version); setSaved(false); setError(false);
  }
  function toggle(id: string, checked: boolean) {
    setSelected(current => checked ? [...current, id] : current.filter(value => value !== id));
    if (!checked && defaultId === id) setDefaultId("");
  }
  async function save() {
    if (!isHermaEan13(barcode) || !selected.includes(defaultId) || !navigator.onLine || busy) { setError(true); return; }
    setBusy(true); setError(false); setSaved(false);
    try {
      const { error: failure } = await client.rpc("save_herma_mapping", { p_barcode: barcode, p_default: defaultId, p_products: selected, p_expected_version: version, p_active: active });
      if (failure) throw failure;
      await load(); reset(); setSaved(true);
    } catch { setError(true); } finally { setBusy(false); }
  }
  return <section className="inventory-page">
    <h2>{text("HERMA barcode mappings", "HERMA-stregkodetilknytninger")}</h2>
    <p>{text("Choose existing width-specific substrate products and a standard width. Changes require protected access and do not receive stock.", "Vælg eksisterende substratprodukter med bredde og en standardbredde. Ændringer kræver beskyttet adgang og modtager ikke lager.")}</p>
    {error ? <p role="alert">{text("Could not save or load. Check the barcode, widths and current version, then try again.", "Kunne ikke gemme eller indlæse. Kontrollér stregkode, bredder og aktuel version, og prøv igen.")}</p> : null}
    {saved ? <p role="status">{text("Mapping saved.", "Tilknytning gemt.")}</p> : null}
    <div className="substrate-form"><label><span>{text("HERMA EAN-13 barcode", "HERMA EAN-13-stregkode")}</span><input value={barcode} disabled={version !== null} onChange={event => { setBarcode(event.target.value.trim()); }} inputMode="numeric" autoComplete="off" /></label>
      <fieldset><legend>{text("Available widths", "Tilgængelige bredder")}</legend>{products.map(product => <label key={product.id}><input type="checkbox" checked={selected.includes(product.id)} onChange={event => { toggle(product.id, event.target.checked); }} /> {product.displayName} · {product.widthMm} mm</label>)}</fieldset>
      <label><span>{text("Standard width", "Standardbredde")}</span><select value={defaultId} onChange={event => { setDefaultId(event.target.value); }}><option value="">{text("Select", "Vælg")}</option>{products.filter(product => selected.includes(product.id)).map(product => <option key={product.id} value={product.id}>{product.displayName} · {product.widthMm} mm</option>)}</select></label>
      <label><input type="checkbox" checked={active} onChange={event => { setActive(event.target.checked); }} /> {text("Active", "Aktiv")}</label>
      <div className="inventory-actions"><button type="button" disabled={busy || !navigator.onLine} onClick={() => { void save(); }}>{text("Save mapping", "Gem tilknytning")}</button><button type="button" disabled={busy} onClick={reset}>{text("New mapping", "Ny tilknytning")}</button></div>
    </div>
    <h3>{text("Saved mappings", "Gemte tilknytninger")}</h3><ul>{mappings.map(item => <li key={item.barcode}>{item.barcode} · {item.is_active ? text("Active", "Aktiv") : text("Inactive", "Inaktiv")} <button type="button" onClick={() => { edit(item); }}>{text("Edit", "Rediger")}</button></li>)}</ul>
  </section>;
}
