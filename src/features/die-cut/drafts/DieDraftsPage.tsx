import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "../library/library.css";
import type { DieLibraryProvider } from "../infrastructure/supabaseDieAdapter";
import { createDefaultDieProvider } from "../library/libraryProvider";
import { useLibraryText } from "../library/libraryText";
import { useI18n } from "../../../shared/i18n/I18nContext";
import { deleteDraft, draftExpiresAt, draftExpiresSoon, listDrafts, type DieDraft } from "./draftStore";

type State = { status: "loading" } | { status: "signedOut" } | { status: "failed" } | { status: "ready"; userId: string; drafts: DieDraft[] };

// "My drafts" (slice 6, D-183): the signed-in author's personal die drafts on
// this device. Nothing is listed while signed out, and other users' drafts are
// never shown. Drafts expire 30 days after their last edit, with a warning in
// the last 7 days.
export default function DieDraftsPage({ provider: given, now }: { provider?: DieLibraryProvider | null; now?: Date }) {
  const text = useLibraryText();
  const { language } = useI18n();
  const locale = language === "da" ? "da-DK" : "en-GB";
  const [provider] = useState(() => given === undefined ? createDefaultDieProvider() : given);
  const [state, setState] = useState<State>(() => provider ? { status: "loading" } : { status: "signedOut" });
  const [confirming, setConfirming] = useState<string | null>(null);
  const [clock] = useState(() => now ?? new Date());

  useEffect(() => {
    if (!provider) return;
    let active = true;
    provider.sessionUserId().then(async (userId) => {
      if (!userId) { if (active) setState({ status: "signedOut" }); return; }
      const drafts = await listDrafts(userId, clock);
      if (active) setState({ status: "ready", userId, drafts });
    }).catch(() => { if (active) setState({ status: "failed" }); });
    return () => { active = false; };
  }, [provider, clock]);

  async function remove(userId: string, id: string) {
    try {
      await deleteDraft(userId, id);
      setConfirming(null);
      setState({ status: "ready", userId, drafts: await listDrafts(userId, clock) });
    } catch { setState({ status: "failed" }); }
  }

  return <section className="die-library">
    <p className="dl-back"><Link to="/dies">{text.backToLibrary}</Link></p>
    <p className="dl-notice" role="note">{text.draftsLead}</p>
    {state.status === "loading" && <p role="status">{text.loading}</p>}
    {state.status === "signedOut" && <p role="alert">{text.draftsSignedOut}</p>}
    {state.status === "failed" && <p role="alert">{text.loadFailed}</p>}
    {state.status === "ready" && state.drafts.length === 0 && <p>{text.noDrafts}</p>}
    {state.status === "ready" && state.drafts.length > 0 && <ul className="dl-list">
      {state.drafts.map((draft) => {
        const soon = draftExpiresSoon(draft, clock);
        return <li key={draft.id} className="dl-card">
          <div className="dl-card-main">
            <div>
              <h2>{draft.dieName}</h2>
              <p className="dl-meta">
                <span>{text.wink}: <strong>{draft.winkNumber}</strong></span>
                <span>{text.draftBase} {draft.baseVersion}</span>
                <span>{text.lastEdited}: <time dateTime={draft.updatedAt}>{new Date(draft.updatedAt).toLocaleString(locale)}</time></span>
              </p>
              <p className="dl-badges">
                <span className={`dl-badge ${soon ? "dl-warn" : "dl-muted"}`}>{soon ? `${text.deletesSoon}: ` : `${text.deletesOn} `}
                  {draftExpiresAt(draft).toLocaleDateString(locale)}</span>
              </p>
            </div>
            <div className="dl-card-actions">
              <Link className="dl-button dl-primary" to={`/dies/designer/${draft.dieId}?draft=${draft.id}`}>{text.openDraft}</Link>
              <button type="button" className="dl-button" aria-expanded={confirming === draft.id} onClick={() => { setConfirming(draft.id); }}>{text.deleteDraft}</button>
            </div>
          </div>
          {confirming === draft.id && <div className="dl-form" role="group" aria-label={text.deleteDraft}>
            <p>{text.confirmDeleteDraft}</p>
            <div className="dl-card-actions">
              <button type="button" className="dl-button dl-primary" onClick={() => { void remove(state.userId, draft.id); }}>{text.deleteDraft}</button>
              <button type="button" className="dl-button" onClick={() => { setConfirming(null); }}>{text.cancel}</button>
            </div>
          </div>}
        </li>;
      })}
    </ul>}
  </section>;
}
