import { useState } from "react";
import { useI18n } from "../../shared/i18n/I18nContext";
import type { HermaNewProduct } from "./hermaOfflineStore";

type TextField = Exclude<keyof HermaNewProduct, "lowStockCount" | "thicknessMicrometres" | "grammageGPerM2" | "coreDiameterMm">;
type NumericField = "lowStockCount" | "thicknessMicrometres" | "grammageGPerM2" | "coreDiameterMm";
const fields: { key: TextField; en: string; da: string }[] = [
  { key: "displayName", en: "Product name", da: "Produktnavn" },
  { key: "supplierManufacturer", en: "Supplier", da: "Leverandør" },
  { key: "supplierProductCode", en: "Supplier product code", da: "Leverandørens produktkode" },
  { key: "storageLocation", en: "Storage location", da: "Lagerplacering" },
  { key: "reportingGroup", en: "Reporting group", da: "Rapporteringsgruppe" },
  { key: "materialFamily", en: "Material family", da: "Materialefamilie" },
  { key: "appearance", en: "Appearance", da: "Udseende" },
  { key: "treatmentSpecification", en: "Treatment", da: "Behandling" },
  { key: "faceMaterialCode", en: "Face material code", da: "Frontmaterialekode" },
  { key: "adhesiveCode", en: "Adhesive code", da: "Klæberkode" },
  { key: "linerCode", en: "Liner code", da: "Bærepapirkode" },
  { key: "technicalNotes", en: "Technical notes", da: "Tekniske noter" },
];
const numbers: { key: NumericField; en: string; da: string }[] = [
  { key: "lowStockCount", en: "Low-stock roll count", da: "Grænse for lavt antal ruller" },
  { key: "thicknessMicrometres", en: "Thickness (µm)", da: "Tykkelse (µm)" },
  { key: "grammageGPerM2", en: "Grammage (g/m²)", da: "Gramvægt (g/m²)" },
  { key: "coreDiameterMm", en: "Core diameter (mm)", da: "Kernediameter (mm)" },
];

export function HermaNewProductSummary({ product }: { product: HermaNewProduct }) {
  const { language } = useI18n(); const text = (en: string, da: string) => language === "da" ? da : en;
  return <dl>{fields.map(field => <div key={field.key}><dt>{text(field.en, field.da)}</dt><dd>{product[field.key] || "—"}</dd></div>)}
    {numbers.map(field => <div key={field.key}><dt>{text(field.en, field.da)}</dt><dd>{product[field.key] ?? "—"}</dd></div>)}</dl>;
}

export function HermaNewProductForm({ template, widthMm, onUse, onCancel }: { template: HermaNewProduct; widthMm: number; onUse: (product: HermaNewProduct) => void; onCancel: () => void }) {
  const { language } = useI18n(); const text = (en: string, da: string) => language === "da" ? da : en;
  const [values, setValues] = useState<HermaNewProduct>(template); const [error, setError] = useState(false);
  function choose() {
    if (!values.displayName.trim() || !values.supplierManufacturer.trim() || !values.supplierProductCode.trim() || !values.storageLocation.trim()
      || !Number.isSafeInteger(values.lowStockCount) || values.lowStockCount < 0
      || [values.thicknessMicrometres, values.grammageGPerM2, values.coreDiameterMm].some(n => n !== null && (!Number.isFinite(n) || n <= 0))) { setError(true); return; }
    setError(false); onUse(values);
  }
  return <section className="substrate-form"><h3>{text("Propose new width", "Foreslå ny bredde")} · {widthMm} mm</h3>
    <p>{text("Review the copied details. Product creation and stock receipt require protected online confirmation and happen together.", "Gennemse de kopierede oplysninger. Produktoprettelse og lagermodtagelse kræver beskyttet onlinebekræftelse og sker samlet.")}</p>
    {error ? <p role="alert">{text("Check the required product details and numeric values.", "Kontrollér de påkrævede produktoplysninger og talværdier.")}</p> : null}
    {fields.map(field => <label key={field.key}><span>{text(field.en, field.da)}</span><input value={values[field.key]} onChange={event => { setValues(current => ({ ...current, [field.key]: event.target.value })); }} /></label>)}
    {numbers.map(field => <label key={field.key}><span>{text(field.en, field.da)}</span><input type="number" min="0" step={field.key === "lowStockCount" ? "1" : "any"} value={values[field.key] ?? ""} onChange={event => { const raw = event.target.value; setValues(current => ({ ...current, [field.key]: raw === "" ? (field.key === "lowStockCount" ? -1 : null) : Number(raw) })); }} /></label>)}
    <button type="button" onClick={choose}>{text("Use these details", "Brug disse oplysninger")}</button><button type="button" onClick={onCancel}>{text("Cancel", "Annuller")}</button>
  </section>;
}
