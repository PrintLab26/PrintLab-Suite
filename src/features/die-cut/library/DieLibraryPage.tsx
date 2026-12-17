import { useCallback, useEffect, useState, type SyntheticEvent } from "react";
import { Link } from "react-router-dom";
import "./library.css";
import { DieOperationError, type DieAccess, type DieHistoryEntry, type DieLibraryProvider, type DieRecord } from "../infrastructure/supabaseDieAdapter";
import { isLowStock, matchesSearch, parseCount } from "./libraryModel";
import { useLibraryText } from "./libraryText";
import { createDefaultDieProvider, errorMessage } from "./libraryProvider";
import { useI18n } from "../../../shared/i18n/I18nContext";

type LoadState = { status: "loading" } | { status: "failed" } | { status: "ready"; dies: DieRecord[]; access: DieAccess };

// Die Library (slice 3, architecture §9): list, search, archive/restore,
// threshold and history. Any signed-in user can view (D-182); changes are
// offered only to holders of the matching permission and enforced server-side.
export default function DieLibraryPage({ provider: given }: { provider?: DieLibraryProvider | null }) {
  const text = useLibraryText();
  const [provider] = useState(() => given === undefined ? createDefaultDieProvider() : given);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [query, setQuery] = useState("");
  const [state, setState] = useState<LoadState>(() => provider ? { status: "loading" } : { status: "failed" });
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!provider) return;
    try {
      const [dies, access] = await Promise.all([provider.listDies(includeArchived), provider.access()]);
      setState({ status: "ready", dies, access });
    } catch { setState({ status: "failed" }); }
  }, [provider, includeArchived]);

  useEffect(() => {
    if (!provider) return;
    let active = true;
    Promise.all([provider.listDies(includeArchived), provider.access()])
      .then(([dies, access]) => { if (active) setState({ status: "ready", dies, access }); }, () => { if (active) setState({ status: "failed" }); });
    return () => { active = false; };
  }, [provider, includeArchived]);

  const can = (code: string) => state.status === "ready" && state.access.permissionCodes.includes(code);
  const visible = state.status === "ready" ? state.dies.filter((die) => matchesSearch(die, query)) : [];

  return <section className="die-library">
    <div className="dl-heading">
      <p>{text.libraryLead}</p>
      <div className="dl-links">
        {can("dies.records_manage") && <Link className="dl-button dl-primary" to="/dies/new">{text.newDie}</Link>}
        {can("dies.settings_manage") && <Link className="dl-button" to="/dies/profiles">{text.machineProfiles}</Link>}
      </div>
    </div>
    <div className="dl-filters">
      <label className="dl-field"><span>{text.search}</span><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); }} /></label>
      <label className="dl-check"><input type="checkbox" checked={includeArchived} onChange={(event) => { setIncludeArchived(event.target.checked); }} /> {text.showArchived}</label>
    </div>
    {state.status === "loading" && <p role="status">{text.loading}</p>}
    {state.status === "failed" && <p role="alert">{text.loadFailed}</p>}
    {state.status === "ready" && state.dies.length === 0 && <p>{text.empty}</p>}
    {state.status === "ready" && state.dies.length > 0 && visible.length === 0 && <p>{text.noMatches}</p>}
    {visible.length > 0 && <ul className="dl-list">
      {visible.map((die) => <li key={die.id} className="dl-card">
        <div className="dl-card-main">
          <div>
            <h2>{die.name}</h2>
            <p className="dl-meta"><span>{text.wink}: <strong>{die.winkNumber}</strong></span><span>{text.quantity}: <strong>{die.usableQuantity}</strong></span><span>{text.threshold}: <strong>{die.lowStockThreshold}</strong></span></p>
            <p className="dl-badges">
              <span className={`dl-badge ${die.archived ? "dl-muted" : "dl-ok"}`}>{die.archived ? text.archived : text.active}</span>
              {isLowStock(die) && <span className="dl-badge dl-warn">{text.lowStock}</span>}
              {die.newerProfileAvailable && !die.archived && <span className="dl-badge dl-info">{text.newerProfile}</span>}
            </p>
          </div>
          <div className="dl-card-actions">
            {!die.archived && <Link className="dl-button dl-primary" to={`/dies/designer/${die.id}`}>{text.openDesigner}</Link>}
            <button type="button" className="dl-button" aria-expanded={openId === die.id} onClick={() => { setOpenId(openId === die.id ? null : die.id); }}>{openId === die.id ? text.hideDetails : text.details}</button>
          </div>
        </div>
        {openId === die.id && provider && <DieDetails die={die} provider={provider} canEdit={can("dies.designs_edit")} canSettings={can("dies.settings_manage")} onChanged={load} />}
      </li>)}
    </ul>}
  </section>;
}

function DieDetails({ die, provider, canEdit, canSettings, onChanged }: { die: DieRecord; provider: DieLibraryProvider; canEdit: boolean; canSettings: boolean; onChanged: () => Promise<void> }) {
  const text = useLibraryText();
  const { language } = useI18n();
  const [history, setHistory] = useState<DieHistoryEntry[] | null>(null);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [mode, setMode] = useState<"none" | "archive" | "threshold">("none");
  const [reason, setReason] = useState("");
  const [threshold, setThreshold] = useState(String(die.lowStockThreshold));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    provider.history(die.id).then((entries) => { if (active) setHistory(entries); }, () => { if (active) setHistoryFailed(true); });
    return () => { active = false; };
  }, [provider, die.id, die.version]);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const note = reason.trim();
    if (!note) { setMessage(text.reasonRequired); return; }
    const nextThreshold = parseCount(threshold);
    if (mode === "threshold" && (nextThreshold === null || nextThreshold === die.lowStockThreshold)) { setMessage(text.thresholdInvalid); return; }
    setBusy(true); setMessage("");
    try {
      if (mode === "archive") await provider.setArchived({ id: die.id, expectedVersion: die.version, archived: !die.archived, reason: note });
      else if (nextThreshold !== null) await provider.setThreshold({ id: die.id, expectedVersion: die.version, threshold: nextThreshold, reason: note });
      setMode("none"); setReason("");
      await onChanged();
    } catch (error) {
      setMessage(mode === "threshold" && error instanceof DieOperationError && error.code === "PERMISSION_DENIED" ? text.needsMfa : errorMessage(text, error));
    } finally { setBusy(false); }
  }

  const locale = language === "da" ? "da-DK" : "en-GB";
  return <div className="dl-details">
    <div className="dl-card-actions">
      {canEdit && <button type="button" className="dl-button" disabled={busy} onClick={() => { setMode("archive"); setMessage(""); }}>{die.archived ? text.restore : text.archive}</button>}
      {canSettings && !die.archived && <button type="button" className="dl-button" disabled={busy} onClick={() => { setMode("threshold"); setMessage(""); }}>{text.changeThreshold}</button>}
    </div>
    {mode !== "none" && <form className="dl-form" onSubmit={(event) => { void submit(event); }}>
      {mode === "threshold" && <label className="dl-field"><span>{text.newThreshold}</span><input inputMode="numeric" value={threshold} onChange={(event) => { setThreshold(event.target.value); }} /></label>}
      <label className="dl-field"><span>{text.reason}</span><input value={reason} maxLength={500} onChange={(event) => { setReason(event.target.value); }} /></label>
      <div className="dl-card-actions">
        <button type="submit" className="dl-button dl-primary" disabled={busy}>{mode === "archive" ? (die.archived ? text.restore : text.archive) : text.confirm}</button>
        <button type="button" className="dl-button" disabled={busy} onClick={() => { setMode("none"); setMessage(""); }}>{text.cancel}</button>
      </div>
    </form>}
    {message && <p role="alert" className="dl-error">{message}</p>}
    <h3>{text.history}</h3>
    {historyFailed && <p role="alert" className="dl-error">{text.loadFailed}</p>}
    {history?.length === 0 && <p>{text.historyEmpty}</p>}
    {history && history.length > 0 && <ol className="dl-history">
      {history.map((entry, index) => <li key={`${entry.createdAt}-${String(index)}`}>
        <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString(locale)}</time>
        <strong>{text.actionNames[entry.action] ?? entry.action}</strong>
        {entry.entryKind === "quantity" && <span>{entry.quantityBefore} → {entry.quantityAfter}</span>}
        {entry.action === "threshold" && <span>{entry.thresholdBefore} → {entry.thresholdAfter}</span>}
        <span>{entry.actorName}</span>
        {entry.reason && <span className="dl-reason">{entry.reason}</span>}
      </li>)}
    </ol>}
  </div>;
}
