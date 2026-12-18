import { useCallback, useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import "../designer/designer.css";
import "./library.css";
import type { DieCutTabOutput, DieSpecification, SavedState } from "../../../domain/die-cut/engine";
import { validateDesignWithLegacy } from "../../../domain/die-cut/legacyNormalize";
import { DieCutDesigner } from "../designer/DieCutDesigner";
import type { ActiveProfile, DieLibraryProvider } from "../infrastructure/supabaseDieAdapter";
import { createDefaultDieProvider, errorMessage } from "./libraryProvider";
import { activeVersionId, designerBaseForNewDie, finisherProfiles, parseCount, pressProfiles, startingDieDesign } from "./libraryModel";
import { useLibraryText } from "./libraryText";
import { useLeaveGuard } from "./useLeaveGuard";

/** A design the legacy normalizer accepted, with the profile versions it pins. */
interface Checked { design: DieSpecification; pressVersionId: string; finisherVersionId: string; pressName: string; finisherName: string }
type Phase = { kind: "design"; base: SavedState; key: number } | { kind: "details"; saved: SavedState; checked: Checked };

/**
 * Design-first die creation (D-205).
 *
 * mode "create" (/dies/new, wrapped in ProtectedAccessGate for
 * dies.records_manage with MFA): design the plate in the full designer on the
 * published machine profiles, then enter name, WINK number, opening quantity
 * and threshold, and create the record with the unchanged create operation.
 *
 * mode "design" (/dies/designer): the same designer for any signed-in user;
 * nothing is stored. Holders of dies.records_manage can carry the design to
 * /dies/new.
 */
export default function DieCreatePage({ provider: given, mode = "create" }: { provider?: DieLibraryProvider | null; mode?: "create" | "design" }) {
  const text = useLibraryText();
  const navigate = useNavigate();
  const location = useLocation();
  const incoming = (location.state as { design?: DieSpecification } | null)?.design;
  const [provider] = useState(() => given === undefined ? createDefaultDieProvider() : given);
  const [profiles, setProfiles] = useState<ActiveProfile[] | null>(null);
  const [canCreate, setCanCreate] = useState(false);
  const [loadFailed, setLoadFailed] = useState(() => !provider);
  // One operation id per page session makes an uncertain retry idempotent; the
  // die's id is the design's id (create_die_type).
  const [operationId] = useState(() => crypto.randomUUID());
  const [dieId] = useState(() => crypto.randomUUID());
  const [phase, setPhase] = useState<Phase | null>(null);
  // Set once there is work to lose: a design change, a carried-over design or a checked design.
  const [touched, setTouched] = useState(false);
  const [form, setForm] = useState({ name: "", wink: "", openingQuantity: "0", threshold: "0" });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);

  useEffect(() => {
    let active = true;
    if (!provider) return;
    Promise.all([provider.listProfiles(), mode === "design" ? provider.access().catch(() => null) : Promise.resolve(null)]).then(([rows, access]) => {
      if (!active) return;
      setProfiles(rows);
      setCanCreate(mode === "create" || Boolean(access?.permissionCodes.includes("dies.records_manage")));
      const press = pressProfiles(rows)[0];
      const finisher = finisherProfiles(rows)[0];
      if (!press || !finisher) return;
      const design = incoming ? { ...structuredClone(incoming), id: dieId } : startingDieDesign(dieId, press, finisher, new Date().toISOString());
      setPhase({ kind: "design", base: designerBaseForNewDie(rows, design), key: 0 });
      if (incoming) { setTouched(true); setForm((current) => ({ ...current, name: incoming.name })); }
    }, () => { if (active) setLoadFailed(true); });
    return () => { active = false; };
    // The incoming design is read once when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, mode, dieId]);

  // Unstored work: a changed design, a design carried over from the free
  // designer, or a checked design waiting for its details.
  useLeaveGuard(!created && touched, text.leaveWarning);

  /** The design being edited, checked by the unchanged legacy normalizer. */
  const check = useCallback((saved: SavedState): Checked | string => {
    if (!profiles) return text.errors.FAILED;
    const design = saved.dieSpecifications.find((die) => die.id === saved.activeDieId) ?? saved.dieSpecifications[0];
    const press = saved.pressProfiles.find((item) => item.id === design?.pressProfileId);
    const finisher = saved.finisherProfiles.find((item) => item.id === design?.finisherProfileId);
    if (!design || !press || !finisher) return text.errors.INVALID;
    // The legacy normalizer requires a name, which is entered in the details
    // step: check the plate with a stand-in name here, and the real name again
    // before creating.
    const checked = validateDesignWithLegacy({ ...design, id: dieId, name: design.name.trim() || "-" }, press, finisher);
    if (!checked.ok) return checked.message;
    const pressVersionId = activeVersionId(profiles, press.id);
    const finisherVersionId = activeVersionId(profiles, finisher.id);
    if (!pressVersionId || !finisherVersionId) return text.errors.STALE;
    return { design: { ...checked.design, name: design.name.trim() }, pressVersionId, finisherVersionId, pressName: press.name, finisherName: finisher.name };
  }, [profiles, dieId, text]);

  const proceed = useCallback((saved: SavedState): Promise<string | null> => {
    const checked = check(saved);
    if (typeof checked === "string") return Promise.resolve(checked);
    if (mode === "design") {
      setCreated(true);
      void navigate("/dies/new", { state: { design: checked.design } });
      return Promise.resolve(null);
    }
    setMessage("");
    setTouched(true);
    setPhase({ kind: "details", saved, checked });
    return Promise.resolve(null);
  }, [check, mode, navigate]);

  const onChange = useCallback((output: DieCutTabOutput) => { if (output.dirty) setTouched(true); }, []);
  const callbacks = useMemo(() => ({ onChange }), [onChange]);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!provider || phase?.kind !== "details") return;
    const openingQuantity = parseCount(form.openingQuantity);
    const threshold = parseCount(form.threshold);
    if (!form.name.trim() || !form.wink.trim() || openingQuantity === null || threshold === null) { setMessage(text.requiredField); return; }
    const { checked, saved } = phase;
    const press = saved.pressProfiles.find((item) => item.id === checked.design.pressProfileId);
    const finisher = saved.finisherProfiles.find((item) => item.id === checked.design.finisherProfileId);
    if (!press || !finisher) { setMessage(text.errors.INVALID); return; }
    // The name is part of the design; check the named design again.
    const named = validateDesignWithLegacy({ ...checked.design, name: form.name.trim() }, press, finisher);
    if (!named.ok) { setMessage(named.message); return; }
    setBusy(true); setMessage("");
    try {
      const id = await provider.createDie({ operationId, winkNumber: form.wink.trim(), design: named.design, pressVersionId: checked.pressVersionId,
        finisherVersionId: checked.finisherVersionId, openingQuantity, threshold });
      setCreated(true);
      void navigate(`/dies/designer/${id}`);
    } catch (error) { setMessage(errorMessage(text, error)); } finally { setBusy(false); }
  }

  if (loadFailed) return <section className="die-library"><p role="alert">{text.loadFailed}</p><Link to="/dies">{text.backToLibrary}</Link></section>;
  if (!profiles) return <section className="die-library"><p role="status">{text.loading}</p></section>;
  if (!phase) return <section className="die-library"><p role="alert">{text.noProfiles}</p><Link to="/dies/profiles">{text.machineProfiles}</Link></section>;

  if (phase.kind === "design") {
    const notice = mode === "create" ? text.newDieNotice : canCreate ? text.freeDesignerNotice : text.freeDesignerViewOnly;
    const label = mode === "create" ? text.continueToDetails : canCreate ? text.createFromDesign : null;
    return <section className="die-designer-page">
      <p><Link to="/dies">{text.backToLibrary}</Link></p>
      <DieCutDesigner key={phase.key} base={phase.base} callbacks={callbacks} persist={proceed} notice={notice} primaryLabel={label} />
    </section>;
  }

  const { checked, saved } = phase;
  const design = checked.design;
  const set = (key: keyof typeof form) => (value: string) => { setForm((current) => ({ ...current, [key]: value })); };
  const field = (key: keyof typeof form, label: string, numeric?: "numeric") =>
    <label className="dl-field"><span>{label}</span><input required inputMode={numeric} maxLength={key === "name" ? 200 : key === "wink" ? 100 : undefined}
      value={form[key]} onChange={(event) => { set(key)(event.target.value); }} /></label>;
  const shapeNames: Record<string, string> = { rectangle: text.rectangle, roundedRectangle: text.roundedRectangle, circle: text.circle, ellipse: text.ellipse };
  const size = design.label.shape === "circle" ? `Ø ${String(design.label.widthMm)} mm` : `${String(design.label.widthMm)} × ${String(design.label.lengthMm)} mm`;

  return <section className="die-library">
    <p><Link to="/dies">{text.backToLibrary}</Link></p>
    <form className="dl-panel dl-form" onSubmit={(event) => { void submit(event); }} noValidate>
      <h2>{text.detailsTitle}</h2>
      <p>{text.detailsLead}</p>
      <dl className="dl-summary" aria-label={text.designSummary}>
        <dt>{text.press}</dt><dd>{checked.pressName}</dd>
        <dt>{text.finisher}</dt><dd>{checked.finisherName}</dd>
        <dt>{text.labelSize}</dt><dd>{shapeNames[design.label.shape] ?? design.label.shape}, {size}</dd>
        <dt>{text.labelsLayout}</dt><dd>{design.layout.labelsAcross} × {design.layout.labelsAround}</dd>
      </dl>
      <div className="dl-grid">
        {field("name", text.name)}
        {field("wink", text.wink)}
        {field("openingQuantity", text.openingQuantity, "numeric")}
        {field("threshold", text.threshold, "numeric")}
      </div>
      {message && <p role="alert" className="dl-error">{message}</p>}
      <div className="dl-card-actions">
        <button type="button" className="dl-button" disabled={busy} onClick={() => { setMessage(""); setPhase({ kind: "design", base: saved, key: Date.now() }); }}>{text.backToDesign}</button>
        <button type="submit" className="dl-button dl-primary" disabled={busy}>{busy ? text.creating : text.create}</button>
      </div>
    </form>
  </section>;
}
