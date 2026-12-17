import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import "../designer/designer.css";
import "./library.css";
import type { SavedState } from "../../../domain/die-cut/engine";
import { validateDesignWithLegacy } from "../../../domain/die-cut/legacyNormalize";
import { DieCutDesigner } from "../designer/DieCutDesigner";
import type { ActiveProfile, DieLibraryProvider, DieRecord } from "../infrastructure/supabaseDieAdapter";
import { createDefaultDieProvider, errorMessage } from "./libraryProvider";
import { activeVersionId, designerBaseForRecord } from "./libraryModel";
import { useLibraryText } from "./libraryText";

type Loaded = { record: DieRecord; profiles: ActiveProfile[]; base: SavedState };

// Designer for one shared library record (slice 3). Saving runs the unchanged
// legacy normalizer in the browser (D-188), then save_die_design with the
// record's version for stale-change protection.
export default function DieRecordDesignerPage({ provider: given }: { provider?: DieLibraryProvider | null }) {
  const text = useLibraryText();
  const { id = "" } = useParams();
  const [provider] = useState(() => given === undefined ? createDefaultDieProvider() : given);
  const [state, setState] = useState<"loading" | "failed" | "missing" | Loaded>(() => provider ? "loading" : "failed");
  const version = useRef(0);

  useEffect(() => {
    let active = true;
    if (!provider) return;
    Promise.all([provider.listDies(false), provider.listProfiles()]).then(([dies, profiles]) => {
      if (!active) return;
      const record = dies.find((die) => die.id === id);
      if (!record) { setState("missing"); return; }
      version.current = record.version;
      setState({ record, profiles, base: designerBaseForRecord(record, profiles) });
    }, () => { if (active) setState("failed"); });
    return () => { active = false; };
  }, [provider, id]);

  const loaded = typeof state === "object" ? state : null;
  const persist = useCallback(async (saved: SavedState): Promise<string | null> => {
    if (!provider || !loaded) return text.errors.FAILED;
    const design = saved.dieSpecifications.find((die) => die.id === loaded.record.id);
    const press = saved.pressProfiles.find((item) => item.id === design?.pressProfileId);
    const finisher = saved.finisherProfiles.find((item) => item.id === design?.finisherProfileId);
    if (!design || !press || !finisher) return text.errors.INVALID;
    const checked = validateDesignWithLegacy(design, press, finisher);
    if (!checked.ok) return checked.message;
    const pressVersionId = activeVersionId(loaded.profiles, press.id);
    const finisherVersionId = activeVersionId(loaded.profiles, finisher.id);
    if (!pressVersionId || !finisherVersionId) return text.errors.STALE;
    try {
      version.current = await provider.saveDesign({ id: loaded.record.id, expectedVersion: version.current, design: checked.design, pressVersionId, finisherVersionId, reason: null });
      return null;
    } catch (error) { return errorMessage(text, error); }
  }, [provider, loaded, text]);

  if (state === "loading") return <section className="die-library"><p role="status">{text.loading}</p></section>;
  if (state === "failed" || state === "missing") return <section className="die-library">
    <p role="alert">{state === "failed" ? text.loadFailed : text.dieNotFound}</p><Link to="/dies">{text.backToLibrary}</Link>
  </section>;

  return <section className="die-designer-page">
    <p className="dl-back"><Link to="/dies">{text.backToLibrary}</Link> · <strong>{state.record.name}</strong> · {text.wink} {state.record.winkNumber}</p>
    {state.record.newerProfileAvailable && <p className="dl-notice" role="note">{text.designerOlderProfile}</p>}
    <DieCutDesigner base={state.base} persist={persist} notice={text.designerNotice} savedMessage={text.designerSaved} />
  </section>;
}
