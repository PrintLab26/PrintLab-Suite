import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import "../designer/designer.css";
import "./library.css";
import type { DieSpecification, SavedState } from "../../../domain/die-cut/engine";
import { validateDesignWithLegacy } from "../../../domain/die-cut/legacyNormalize";
import { DieCutDesigner } from "../designer/DieCutDesigner";
import { DieOperationError, type ActiveProfile, type DieLibraryProvider, type DieRecord } from "../infrastructure/supabaseDieAdapter";
import { deleteDraft, getDraft, saveDraft, type DieDraft } from "../drafts/draftStore";
import { createDefaultDieProvider, errorMessage } from "./libraryProvider";
import { activeVersionId, designerBaseForRecord } from "./libraryModel";
import { useLibraryText, type LibraryText } from "./libraryText";

type Loaded =
  | { kind: "record"; record: DieRecord; profiles: ActiveProfile[]; base: SavedState }
  | { kind: "draft"; draft: DieDraft; base: SavedState };

interface Pending { design: DieSpecification; pressVersionId: string; finisherVersionId: string }
interface Review { current: DieRecord; pending: Pending }

function baseForDraft(draft: DieDraft): SavedState {
  return { schemaVersion: 1, pressProfiles: [structuredClone(draft.pressPayload)], finisherProfiles: [structuredClone(draft.finisherPayload)],
    dieSpecifications: [structuredClone(draft.design)], activeDieId: draft.design.id };
}

// Designer for one shared library record (slices 3 and 6). Saving runs the
// unchanged legacy normalizer in the browser (D-188), then save_die_design with
// the record's version for stale-change protection. With ?draft=<id> it opens
// the signed-in author's personal draft from this device instead (D-183,
// D-201): that works offline, and Save submits the draft against the version
// it started from; a newer shared version stops for a side-by-side review.
export default function DieRecordDesignerPage({ provider: given }: { provider?: DieLibraryProvider | null }) {
  const text = useLibraryText();
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const draftParam = params.get("draft");
  const [provider] = useState(() => given === undefined ? createDefaultDieProvider() : given);
  const [state, setState] = useState<"loading" | "failed" | "missing" | "draftMissing" | Loaded>(() => provider ? "loading" : "failed");
  const [review, setReview] = useState<Review | null>(null);
  const [status, setStatus] = useState("");
  const version = useRef(0);
  const draftId = useRef<string | null>(draftParam);

  useEffect(() => {
    let active = true;
    if (!provider) return;
    if (draftParam) {
      provider.sessionUserId().then((userId) => userId ? getDraft(userId, draftParam) : null).then((draft) => {
        if (!active) return;
        if (!draft || draft.dieId !== id) { setState("draftMissing"); return; }
        version.current = draft.baseVersion;
        setState({ kind: "draft", draft, base: baseForDraft(draft) });
      }, () => { if (active) setState("draftMissing"); });
    } else {
      Promise.all([provider.listDies(false), provider.listProfiles()]).then(([dies, profiles]) => {
        if (!active) return;
        const record = dies.find((die) => die.id === id);
        if (!record) { setState("missing"); return; }
        version.current = record.version;
        setState({ kind: "record", record, profiles, base: designerBaseForRecord(record, profiles) });
      }, () => { if (active) setState("failed"); });
    }
    return () => { active = false; };
  }, [provider, id, draftParam]);

  const loaded = typeof state === "object" ? state : null;

  /** The edited design, checked by the legacy normalizer, with the profile versions it pins. */
  const prepare = useCallback((saved: SavedState): Pending | string => {
    if (!loaded) return text.errors.FAILED;
    const design = saved.dieSpecifications.find((die) => die.id === id);
    const press = saved.pressProfiles.find((item) => item.id === design?.pressProfileId);
    const finisher = saved.finisherProfiles.find((item) => item.id === design?.finisherProfileId);
    if (!design || !press || !finisher) return text.errors.INVALID;
    const checked = validateDesignWithLegacy(design, press, finisher);
    if (!checked.ok) return checked.message;
    const pressVersionId = loaded.kind === "draft" ? loaded.draft.pressVersionId : activeVersionId(loaded.profiles, press.id);
    const finisherVersionId = loaded.kind === "draft" ? loaded.draft.finisherVersionId : activeVersionId(loaded.profiles, finisher.id);
    if (!pressVersionId || !finisherVersionId) return text.errors.STALE;
    return { design: checked.design, pressVersionId, finisherVersionId };
  }, [loaded, id, text]);

  const submit = useCallback(async (pending: Pending, expectedVersion: number) => {
    if (!provider) throw new DieOperationError("FAILED");
    version.current = await provider.saveDesign({ id, expectedVersion, design: pending.design, pressVersionId: pending.pressVersionId,
      finisherVersionId: pending.finisherVersionId, reason: null });
    if (draftId.current) {
      const userId = await provider.sessionUserId();
      if (userId) await deleteDraft(userId, draftId.current);
      draftId.current = null;
    }
  }, [provider, id]);

  const persist = useCallback(async (saved: SavedState): Promise<string | null> => {
    const pending = prepare(saved);
    if (typeof pending === "string") return pending;
    setStatus("");
    try {
      await submit(pending, version.current);
      return null;
    } catch (error) {
      if (provider && draftId.current && error instanceof DieOperationError && error.code === "STALE") {
        const current = (await provider.listDies(false).catch(() => [])).find((die) => die.id === id);
        if (current) { setReview({ current, pending }); return text.draftStale; }
      }
      return errorMessage(text, error);
    }
  }, [prepare, submit, provider, id, text]);

  const keepDraft = useCallback(async (saved: SavedState): Promise<string | null> => {
    if (!provider || !loaded) return text.errors.FAILED;
    const userId = await provider.sessionUserId();
    if (!userId) return text.draftsSignedOut;
    const design = saved.dieSpecifications.find((die) => die.id === id);
    const press = saved.pressProfiles.find((item) => item.id === design?.pressProfileId);
    const finisher = saved.finisherProfiles.find((item) => item.id === design?.finisherProfileId);
    const pressVersionId = loaded.kind === "draft" ? loaded.draft.pressVersionId : press ? activeVersionId(loaded.profiles, press.id) : null;
    const finisherVersionId = loaded.kind === "draft" ? loaded.draft.finisherVersionId : finisher ? activeVersionId(loaded.profiles, finisher.id) : null;
    if (!design || !press || !finisher || !pressVersionId || !finisherVersionId) return text.errors.INVALID;
    const name = loaded.kind === "draft" ? loaded.draft.dieName : loaded.record.name;
    const winkNumber = loaded.kind === "draft" ? loaded.draft.winkNumber : loaded.record.winkNumber;
    try {
      const stored = await saveDraft({ id: draftId.current ?? crypto.randomUUID(), userId, dieId: id, dieName: name, winkNumber, baseVersion: version.current,
        design: structuredClone(design), pressVersionId, finisherVersionId, pressPayload: structuredClone(press), finisherPayload: structuredClone(finisher) });
      draftId.current = stored.id;
      return null;
    } catch { return text.errors.FAILED; }
  }, [provider, loaded, id, text]);

  async function submitOverCurrent() {
    if (!review) return;
    try {
      await submit(review.pending, review.current.version);
      setReview(null); setStatus(text.draftSubmitted);
    } catch (error) { setReview(null); setStatus(errorMessage(text, error)); }
  }

  if (state === "loading") return <section className="die-library"><p role="status">{text.loading}</p></section>;
  if (typeof state === "string") return <section className="die-library">
    <p role="alert">{state === "failed" ? text.loadFailed : state === "draftMissing" ? text.draftNotFound : text.dieNotFound}</p>
    <Link to={state === "draftMissing" ? "/dies/drafts" : "/dies"}>{state === "draftMissing" ? text.myDrafts : text.backToLibrary}</Link>
  </section>;

  const name = state.kind === "draft" ? state.draft.dieName : state.record.name;
  const wink = state.kind === "draft" ? state.draft.winkNumber : state.record.winkNumber;
  return <section className="die-designer-page">
    <p className="dl-back"><Link to="/dies">{text.backToLibrary}</Link> · <Link to="/dies/drafts">{text.myDrafts}</Link> · <strong>{name}</strong> · {text.wink} {wink}
      {state.kind === "draft" && <> · {text.draftBase} {state.draft.baseVersion}</>}</p>
    {state.kind === "record" && state.record.newerProfileAvailable && <p className="dl-notice" role="note">{text.designerOlderProfile}</p>}
    {status && <p role="status" className="dl-notice">{status}</p>}
    {review && <DraftReview text={text} review={review} onSubmit={() => { void submitOverCurrent(); }} onKeep={() => { setReview(null); }} />}
    <DieCutDesigner base={state.base} persist={persist} notice={state.kind === "draft" ? text.draftNotice : text.designerNotice}
      savedMessage={state.kind === "draft" ? text.draftSubmitted : text.designerSaved}
      draftAction={{ label: text.saveDraft, savedMessage: text.draftSaved, run: keepDraft }} />
  </section>;
}

function summary(design: DieSpecification) {
  return {
    name: design.name,
    label: `${design.label.shape} ${String(design.label.widthMm)} × ${String(design.label.lengthMm)} mm`,
    layout: `${String(design.layout.labelsAcross)} × ${String(design.layout.labelsAround)}`,
    gaps: `${String(design.layout.gapAcrossMm)} / ${String(design.layout.gapAroundMm)} mm`,
  };
}

function DraftReview({ text, review, onSubmit, onKeep }: { text: LibraryText; review: Review; onSubmit: () => void; onKeep: () => void }) {
  const current = summary(review.current.design);
  const draft = summary(review.pending.design);
  const short = (value: string) => value.slice(0, 8);
  const rows: [string, string, string][] = [
    [text.name, current.name, draft.name],
    [text.reviewLabel, current.label, draft.label],
    [text.reviewLayout, current.layout, draft.layout],
    [text.reviewGaps, current.gaps, draft.gaps],
    [text.reviewProfiles, `${short(review.current.pressVersionId)} / ${short(review.current.finisherVersionId)}`,
      `${short(review.pending.pressVersionId)} / ${short(review.pending.finisherVersionId)}`],
    [text.reviewChanged, new Date(review.current.updatedAt).toLocaleString(), "—"],
  ];
  return <section className="dl-panel" aria-labelledby="dl-review-title">
    <h2 id="dl-review-title">{text.reviewTitle}</h2>
    <p className="dl-notice" role="note">{text.draftStale}</p>
    <table className="dl-review">
      <thead><tr><td /><th scope="col">{text.sharedRecord} ({text.draftBase} {review.current.version})</th><th scope="col">{text.yourDraft}</th></tr></thead>
      <tbody>{rows.map(([label, left, right]) => <tr key={label} className={left !== right && right !== "—" ? "dl-differs" : undefined}><th scope="row">{label}</th><td>{left}</td><td>{right}</td></tr>)}</tbody>
    </table>
    <div className="dl-card-actions">
      <button type="button" className="dl-button dl-primary" onClick={onSubmit}>{text.submitOverCurrent}</button>
      <button type="button" className="dl-button" onClick={onKeep}>{text.keepDraft}</button>
    </div>
  </section>;
}
