import { useEffect, useState, type SyntheticEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./library.css";
import type { DieSpecification } from "../../../domain/die-cut/engine";
import { validateDesignWithLegacy } from "../../../domain/die-cut/legacyNormalize";
import type { ActiveProfile, DieLibraryProvider } from "../infrastructure/supabaseDieAdapter";
import { createDefaultDieProvider, errorMessage } from "./libraryProvider";
import { activeVersionId, finisherProfiles, newDieDesign, parseCount, parseMeasure, pressProfiles } from "./libraryModel";
import { useLibraryText } from "./libraryText";

// The four shapes the legacy normalizer accepts.
type Shape = Extract<DieSpecification["label"]["shape"], "rectangle" | "roundedRectangle" | "circle" | "ellipse">;
const shapes: Shape[] = ["rectangle", "roundedRectangle", "circle", "ellipse"];

// Create a die record with its opening quantity (dies.records_manage + MFA,
// architecture §5). The route is wrapped in ProtectedAccessGate.
export default function DieCreatePage({ provider: given }: { provider?: DieLibraryProvider | null }) {
  const text = useLibraryText();
  const navigate = useNavigate();
  const [provider] = useState(() => given === undefined ? createDefaultDieProvider() : given);
  const [profiles, setProfiles] = useState<ActiveProfile[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(() => !provider);
  // One operation id per form session makes an uncertain retry idempotent.
  const [operationId] = useState(() => crypto.randomUUID());
  const [dieId] = useState(() => crypto.randomUUID());
  const [form, setForm] = useState({ name: "", wink: "", pressId: "", finisherId: "", shape: "rectangle" as Shape, widthMm: "", lengthMm: "", cornerRadiusMm: "0",
    labelsAcross: "1", labelsAround: "1", gapAcrossMm: "0", gapAroundMm: "0", openingQuantity: "0", threshold: "0" });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    if (!provider) return;
    provider.listProfiles().then((rows) => {
      if (!active) return;
      setProfiles(rows);
      setForm((current) => ({ ...current, pressId: pressProfiles(rows)[0]?.id ?? "", finisherId: finisherProfiles(rows)[0]?.id ?? "" }));
    }, () => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [provider]);

  const set = (key: keyof typeof form) => (value: string) => { setForm((current) => ({ ...current, [key]: value })); };

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!provider || !profiles) return;
    const press = pressProfiles(profiles).find((item) => item.id === form.pressId);
    const finisher = finisherProfiles(profiles).find((item) => item.id === form.finisherId);
    const widthMm = parseMeasure(form.widthMm);
    const lengthMm = form.shape === "circle" ? widthMm : parseMeasure(form.lengthMm);
    const cornerRadiusMm = parseMeasure(form.cornerRadiusMm);
    const gapAcrossMm = parseMeasure(form.gapAcrossMm);
    const gapAroundMm = parseMeasure(form.gapAroundMm);
    const labelsAcross = parseCount(form.labelsAcross);
    const labelsAround = parseCount(form.labelsAround);
    const openingQuantity = parseCount(form.openingQuantity);
    const threshold = parseCount(form.threshold);
    if (!press || !finisher || !form.name.trim() || !form.wink.trim() || widthMm === null || lengthMm === null || cornerRadiusMm === null || gapAcrossMm === null || gapAroundMm === null
      || !labelsAcross || !labelsAround || openingQuantity === null || threshold === null) {
      setMessage(text.requiredField); return;
    }
    const design = newDieDesign({ id: dieId, name: form.name, press, finisher, shape: form.shape, widthMm, lengthMm, cornerRadiusMm, labelsAcross, labelsAround, gapAcrossMm, gapAroundMm, now: new Date().toISOString() });
    // D-188: the unchanged legacy normalizer must accept the design first.
    const checked = validateDesignWithLegacy(design, press, finisher);
    if (!checked.ok) { setMessage(checked.message); return; }
    const pressVersionId = activeVersionId(profiles, press.id);
    const finisherVersionId = activeVersionId(profiles, finisher.id);
    if (!pressVersionId || !finisherVersionId) { setMessage(text.noProfiles); return; }
    setBusy(true); setMessage("");
    try {
      const id = await provider.createDie({ operationId, winkNumber: form.wink.trim(), design: checked.design, pressVersionId, finisherVersionId, openingQuantity, threshold });
      void navigate(`/dies/designer/${id}`);
    } catch (error) { setMessage(errorMessage(text, error)); } finally { setBusy(false); }
  }

  if (loadFailed) return <section className="die-library"><p role="alert">{text.loadFailed}</p><Link to="/dies">{text.backToLibrary}</Link></section>;
  if (!profiles) return <section className="die-library"><p role="status">{text.loading}</p></section>;
  const presses = pressProfiles(profiles);
  const finishers = finisherProfiles(profiles);
  if (presses.length === 0 || finishers.length === 0) return <section className="die-library"><p role="alert">{text.noProfiles}</p><Link to="/dies/profiles">{text.machineProfiles}</Link></section>;

  const field = (key: keyof typeof form, label: string, numeric: "decimal" | "numeric" | undefined = "decimal") =>
    <label className="dl-field"><span>{label}</span><input required inputMode={numeric} value={form[key]} onChange={(event) => { set(key)(event.target.value); }} /></label>;

  return <section className="die-library">
    <p><Link to="/dies">{text.backToLibrary}</Link></p>
    <form className="dl-panel dl-form" onSubmit={(event) => { void submit(event); }} noValidate>
      <h2>{text.createTitle}</h2>
      <p>{text.createLead}</p>
      <div className="dl-grid">
        <label className="dl-field"><span>{text.name}</span><input required maxLength={200} value={form.name} onChange={(event) => { set("name")(event.target.value); }} /></label>
        <label className="dl-field"><span>{text.wink}</span><input required maxLength={100} value={form.wink} onChange={(event) => { set("wink")(event.target.value); }} /></label>
        <label className="dl-field"><span>{text.press}</span><select value={form.pressId} onChange={(event) => { set("pressId")(event.target.value); }}>{presses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="dl-field"><span>{text.finisher}</span><select value={form.finisherId} onChange={(event) => { set("finisherId")(event.target.value); }}>{finishers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="dl-field"><span>{text.shape}</span><select value={form.shape} onChange={(event) => { set("shape")(event.target.value); }}>{shapes.map((item) => <option key={item} value={item}>{text[item]}</option>)}</select></label>
        {field("widthMm", text.widthMm)}
        {form.shape !== "circle" && field("lengthMm", text.lengthMm)}
        {form.shape === "roundedRectangle" && field("cornerRadiusMm", text.cornerRadiusMm)}
        {field("labelsAcross", text.labelsAcross, "numeric")}
        {field("labelsAround", text.labelsAround, "numeric")}
        {field("gapAcrossMm", text.gapAcrossMm)}
        {field("gapAroundMm", text.gapAroundMm)}
        {field("openingQuantity", text.openingQuantity, "numeric")}
        {field("threshold", text.threshold, "numeric")}
      </div>
      {message && <p role="alert" className="dl-error">{message}</p>}
      <div className="dl-card-actions"><button type="submit" className="dl-button dl-primary" disabled={busy}>{busy ? text.creating : text.create}</button></div>
    </form>
  </section>;
}
