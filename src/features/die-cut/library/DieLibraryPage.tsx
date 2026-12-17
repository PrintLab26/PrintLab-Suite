import { useCallback, useEffect, useState, type SyntheticEvent } from "react";
import { Link } from "react-router-dom";
import "./library.css";
import {
  DieOperationError, type DamagedOutcome, type DieAccess, type DieAlert, type DieHistoryEntry, type DieLibraryProvider, type DieOrder, type DieRecord, type PresetPlate,
} from "../infrastructure/supabaseDieAdapter";
import { isLowStock, matchesSearch, parseCount } from "./libraryModel";
import { useLibraryText, type LibraryText } from "./libraryText";
import { createDefaultDieProvider, errorMessage } from "./libraryProvider";
import { DieFiles } from "./DieFiles";
import { useI18n } from "../../../shared/i18n/I18nContext";

interface Loaded { dies: DieRecord[]; access: DieAccess; presets: PresetPlate[]; alerts: DieAlert[]; orders: DieOrder[] }
type LoadState = { status: "loading" } | { status: "failed" } | ({ status: "ready" } & Loaded);

async function loadAll(provider: DieLibraryProvider, includeArchived: boolean): Promise<Loaded> {
  // Active dies are always loaded so the damaged-plate switch list is complete.
  const [dies, access, presets, alerts, orders] = await Promise.all([
    provider.listDies(true), provider.access(), provider.listPresetPlates(), provider.listAlerts(false), provider.listOrders(false)]);
  return { dies: includeArchived ? dies : dies.filter((die) => !die.archived), access, presets, alerts, orders };
}

function useLocale() {
  const { language } = useI18n();
  return language === "da" ? "da-DK" : "en-GB";
}

// Die Library (slices 3–5, architecture §9–§11): list, search, purchase alerts
// with their supplier orders and receipts, plate assignments, damaged-plate
// flows, corrections, archive/restore, threshold and history. Any signed-in user can view and acknowledge (D-182);
// changes are offered only to holders of the matching permission and are
// enforced server-side.
export default function DieLibraryPage({ provider: given }: { provider?: DieLibraryProvider | null }) {
  const text = useLibraryText();
  const [provider] = useState(() => given === undefined ? createDefaultDieProvider() : given);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [query, setQuery] = useState("");
  const [state, setState] = useState<LoadState>(() => provider ? { status: "loading" } : { status: "failed" });
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!provider) return;
    try { setState({ status: "ready", ...await loadAll(provider, includeArchived) }); } catch { setState({ status: "failed" }); }
  }, [provider, includeArchived]);

  useEffect(() => {
    if (!provider) return;
    let active = true;
    loadAll(provider, includeArchived).then((loaded) => { if (active) setState({ status: "ready", ...loaded }); }, () => { if (active) setState({ status: "failed" }); });
    return () => { active = false; };
  }, [provider, includeArchived]);

  const can = (code: string) => state.status === "ready" && state.access.permissionCodes.includes(code);
  const visible = state.status === "ready" ? state.dies.filter((die) => matchesSearch(die, query)) : [];
  const presetOf = (dieId: string) => state.status === "ready" ? state.presets.find((preset) => preset.dieTypeId === dieId) : undefined;

  return <section className="die-library">
    <div className="dl-heading">
      <p>{text.libraryLead}</p>
      <div className="dl-links">
        {can("dies.records_manage") && <Link className="dl-button dl-primary" to="/dies/new">{text.newDie}</Link>}
        {can("dies.settings_manage") && <Link className="dl-button" to="/dies/profiles">{text.machineProfiles}</Link>}
        <Link className="dl-button" to="/dies/drafts">{text.myDrafts}</Link>
      </div>
    </div>
    {state.status === "ready" && provider && <AlertsPanel alerts={state.alerts} orders={state.orders} provider={provider}
      canOrder={can("dies.orders_manage")} canReceive={can("dies.receive")} onChanged={load} />}
    <div className="dl-filters">
      <label className="dl-field"><span>{text.search}</span><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); }} /></label>
      <label className="dl-check"><input type="checkbox" checked={includeArchived} onChange={(event) => { setIncludeArchived(event.target.checked); }} /> {text.showArchived}</label>
    </div>
    {state.status === "loading" && <p role="status">{text.loading}</p>}
    {state.status === "failed" && <p role="alert">{text.loadFailed}</p>}
    {state.status === "ready" && state.dies.length === 0 && <p>{text.empty}</p>}
    {state.status === "ready" && state.dies.length > 0 && visible.length === 0 && <p>{text.noMatches}</p>}
    {state.status === "ready" && visible.length > 0 && <ul className="dl-list">
      {visible.map((die) => {
        const preset = presetOf(die.id);
        return <li key={die.id} className="dl-card">
          <div className="dl-card-main">
            <div>
              <h2>{die.name}</h2>
              <p className="dl-meta"><span>{text.wink}: <strong>{die.winkNumber}</strong></span><span>{text.quantity}: <strong>{die.usableQuantity}</strong></span><span>{text.threshold}: <strong>{die.lowStockThreshold}</strong></span></p>
              <p className="dl-meta"><span>{preset ? <>{text.preset}: <strong>{preset.presetLabel}</strong></> : text.noPreset}</span></p>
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
          {openId === die.id && provider && <DieDetails die={die} preset={preset} loaded={state} provider={provider} can={can} onChanged={load} />}
        </li>;
      })}
    </ul>}
  </section>;
}

function stateLabel(text: LibraryText, state: DieAlert["state"]) {
  return state === "needs_ordering" ? text.needsOrdering : state === "ordered" ? text.ordered : state === "no_longer_needed" ? text.noLongerNeeded
    : state === "resolved" ? text.resolvedState : text.closedState;
}

/** Formats a calendar date (YYYY-MM-DD) without shifting it through UTC. */
function formatDate(value: string, locale: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1).toLocaleDateString(locale);
}

function AlertsPanel({ alerts, orders, provider, canOrder, canReceive, onChanged }: {
  alerts: DieAlert[]; orders: DieOrder[]; provider: DieLibraryProvider; canOrder: boolean; canReceive: boolean; onChanged: () => Promise<void>;
}) {
  const text = useLibraryText();
  return <section className="dl-panel dl-alerts" aria-labelledby="dl-alerts-title">
    <h2 id="dl-alerts-title">{text.alertsTitle}</h2>
    <p className="dl-muted-text">{text.alertsLead}</p>
    {alerts.length === 0 && <p>{text.noAlerts}</p>}
    {alerts.length > 0 && <ul className="dl-alert-list">
      {alerts.map((alert) => <AlertCard key={alert.id} alert={alert} order={orders.find((order) => order.alertId === alert.id)} provider={provider}
        canOrder={canOrder} canReceive={canReceive} onChanged={onChanged} />)}
    </ul>}
  </section>;
}

type AlertMode = "none" | "close" | "order" | "edit" | "receive" | "cancel" | "remainder";

function AlertCard({ alert, order, provider, canOrder, canReceive, onChanged }: {
  alert: DieAlert; order: DieOrder | undefined; provider: DieLibraryProvider; canOrder: boolean; canReceive: boolean; onChanged: () => Promise<void>;
}) {
  const text = useLibraryText();
  const locale = useLocale();
  const [mode, setMode] = useState<AlertMode>("none");
  // One operation id per opened form: an uncertain retry reuses it and never records or receives twice.
  const [operationId, setOperationId] = useState(() => crypto.randomUUID());
  const [quantity, setQuantity] = useState("");
  const [date, setDate] = useState("");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function open(next: AlertMode) {
    setMode(next); setMessage(""); setReason(""); setOperationId(crypto.randomUUID());
    setQuantity(next === "edit" && order ? String(order.orderedQuantity) : next === "receive" && order ? String(order.outstandingQuantity) : "");
    setDate(next === "edit" && order ? order.expectedDate : "");
    setReference(next === "edit" && order ? order.reference ?? "" : "");
  }

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const count = parseCount(quantity);
    const note = reason.trim();
    const ref = reference.trim() || null;
    if ((mode === "order" || mode === "edit") && (count === null || count < 1 || !date)) { setMessage(text.orderInvalid); return; }
    if (mode === "receive" && (count === null || count < 1 || !order || count > order.outstandingQuantity)) { setMessage(text.receiptInvalid); return; }
    if ((mode === "close" || mode === "cancel" || mode === "remainder") && !note) { setMessage(text.reasonRequired); return; }
    setBusy(true); setMessage("");
    try {
      if (mode === "close") await provider.closeAlert({ alertId: alert.id, expectedVersion: alert.version, reason: note });
      else if (mode === "order" && count !== null) {
        await provider.recordOrder({ operationId, alertId: alert.id, alertExpectedVersion: alert.version, quantity: count, expectedDate: date, reference: ref });
      } else if (order && mode === "edit" && count !== null) {
        await provider.editOrder({ orderId: order.id, expectedVersion: order.version, quantity: count, expectedDate: date, reference: ref, reason: note || null });
      } else if (order && mode === "receive" && count !== null) {
        await provider.confirmReceipt({ operationId, orderId: order.id, expectedVersion: order.version, quantity: count, note: note || null });
      } else if (order && mode === "cancel") await provider.cancelOrder({ orderId: order.id, expectedVersion: order.version, reason: note });
      else if (order && mode === "remainder") await provider.closeOrderRemainder({ orderId: order.id, expectedVersion: order.version, reason: note });
      setMode("none");
      await onChanged();
    } catch (error) {
      const code = error instanceof DieOperationError ? error.code : "FAILED";
      setMessage(code === "PERMISSION_DENIED" && mode !== "receive" ? text.needsMfa : code === "FAILED" && (mode === "order" || mode === "receive") ? text.uncertain
        : errorMessage(text, error));
    } finally { setBusy(false); }
  }

  async function acknowledge() {
    setBusy(true); setMessage("");
    try { await provider.acknowledgeAlert({ alertId: alert.id, expectedVersion: alert.version }); await onChanged(); }
    catch (error) { setMessage(errorMessage(text, error)); } finally { setBusy(false); }
  }

  const submitLabel = mode === "close" ? text.closeAlert : mode === "order" ? text.recordOrder : mode === "receive" ? text.confirmReceipt
    : mode === "cancel" ? text.cancelOrder : mode === "remainder" ? text.closeRemainder : text.confirm;
  const button = (next: AlertMode, label: string) =>
    <button type="button" className="dl-button" disabled={busy} aria-expanded={mode === next} onClick={() => { open(next); }}>{label}</button>;
  const received = parseCount(quantity);
  return <li className={`dl-alert dl-alert-${alert.state}`}>
    <div className="dl-alert-main">
      <p><strong>{alert.dieName}</strong> · {text.wink} {alert.winkNumber}</p>
      <p className="dl-meta">
        <span className={`dl-badge ${alert.state === "needs_ordering" ? "dl-warn" : "dl-muted"}`}>{stateLabel(text, alert.state)}</span>
        <span>{text.quantity}: <strong>{alert.usableQuantity}</strong></span>
        <span>{text.threshold}: <strong>{alert.lowStockThreshold}</strong></span>
        <span>{text.flagged}: <time dateTime={alert.flaggedAt}>{new Date(alert.flaggedAt).toLocaleString(locale)}</time></span>
        <span>{alert.acknowledgedByName ? `${text.acknowledgedBy} ${alert.acknowledgedByName}` : text.notAcknowledged}</span>
      </p>
      {order && <p className="dl-meta dl-order">
        <strong>{text.orderTitle}</strong>
        <span>{text.orderReceived}: <strong>{order.receivedQuantity} / {order.orderedQuantity}</strong></span>
        <span>{text.outstanding}: <strong>{order.outstandingQuantity}</strong></span>
        <span>{text.expectedDate}: <time dateTime={order.expectedDate}>{formatDate(order.expectedDate, locale)}</time></span>
        {order.overdue && <span className="dl-badge dl-warn">{text.overdue}</span>}
        {order.reference && <span>{order.reference}</span>}
        <span>{text.recordedBy} {order.createdByName}</span>
      </p>}
    </div>
    <div className="dl-card-actions">
      {(alert.state === "needs_ordering" || alert.state === "ordered") && !alert.acknowledgedAt &&
        <button type="button" className="dl-button" disabled={busy} onClick={() => { void acknowledge(); }}>{text.acknowledge}</button>}
      {canOrder && alert.state === "needs_ordering" && !order && button("order", text.recordOrder)}
      {canReceive && order && button("receive", text.confirmReceipt)}
      {canOrder && order && button("edit", text.changeOrder)}
      {canOrder && order && (order.receivedQuantity === 0 ? button("cancel", text.cancelOrder) : button("remainder", text.closeRemainder))}
      {canOrder && alert.state === "no_longer_needed" && !order && button("close", text.closeAlert)}
    </div>
    {mode !== "none" && <form className="dl-form" onSubmit={(event) => { void submit(event); }}>
      {mode === "order" && <p className="dl-notice" role="note">{text.orderLead}</p>}
      {mode === "receive" && order && <>
        <p className="dl-notice" role="note">{text.receiptLead}</p>
        <p className="dl-meta"><span>{text.outstanding}: <strong>{order.outstandingQuantity}</strong></span>
          <span>{text.quantityChange}: <strong>{alert.usableQuantity} → {alert.usableQuantity + (received ?? 0)}</strong></span></p>
      </>}
      {mode === "remainder" && <p className="dl-notice" role="note">{text.closeRemainderLead}</p>}
      {(mode === "order" || mode === "edit") && <>
        <label className="dl-field"><span>{text.orderQuantity}</span><input inputMode="numeric" value={quantity} onChange={(event) => { setQuantity(event.target.value); }} /></label>
        <label className="dl-field"><span>{text.expectedDate}</span><input type="date" value={date} onChange={(event) => { setDate(event.target.value); }} /></label>
        <label className="dl-field"><span>{text.reference}</span><input value={reference} maxLength={120} onChange={(event) => { setReference(event.target.value); }} /></label>
      </>}
      {mode === "receive" && <label className="dl-field"><span>{text.receivedQuantity}</span><input inputMode="numeric" value={quantity} onChange={(event) => { setQuantity(event.target.value); }} /></label>}
      {mode !== "order" && <label className="dl-field"><span>{mode === "receive" ? text.receiptNote : mode === "edit" ? text.optionalReason : text.reason}</span>
        <input value={reason} maxLength={500} onChange={(event) => { setReason(event.target.value); }} /></label>}
      <div className="dl-card-actions">
        <button type="submit" className="dl-button dl-primary" disabled={busy}>{submitLabel}</button>
        <button type="button" className="dl-button" disabled={busy} onClick={() => { setMode("none"); setMessage(""); }}>{text.cancel}</button>
      </div>
    </form>}
    {message && <p role="alert" className="dl-error">{message}</p>}
  </li>;
}

type Mode = "none" | "archive" | "threshold" | "assign" | "remove" | "damaged" | "correct";

function DieDetails({ die, preset, loaded, provider, can, onChanged }: {
  die: DieRecord; preset: PresetPlate | undefined; loaded: Loaded; provider: DieLibraryProvider; can: (code: string) => boolean; onChanged: () => Promise<void>;
}) {
  const text = useLibraryText();
  const locale = useLocale();
  const [history, setHistory] = useState<DieHistoryEntry[] | null>(null);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [mode, setMode] = useState<Mode>("none");
  // One operation id per opened form: an uncertain retry reuses it and is never applied twice.
  const [operationId, setOperationId] = useState(() => crypto.randomUUID());
  const [reason, setReason] = useState("");
  const [number, setNumber] = useState("");
  const [presetId, setPresetId] = useState("");
  const [outcome, setOutcome] = useState<DamagedOutcome>("none");
  const [switchId, setSwitchId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [historyTick, setHistoryTick] = useState(0);

  useEffect(() => {
    let active = true;
    provider.history(die.id).then((entries) => { if (active) setHistory(entries); }, () => { if (active) setHistoryFailed(true); });
    return () => { active = false; };
  }, [provider, die.id, die.version, historyTick]);

  const freePresets = loaded.presets.filter((item) => item.presetActive && !item.dieTypeId);
  const switchDies = loaded.dies.filter((item) => item.id !== die.id && !item.archived && item.usableQuantity >= 1 && !loaded.presets.some((p) => p.dieTypeId === item.id));
  const canOperate = can("dies.plates_operate");

  function open(next: Mode) {
    setMode(next); setMessage(""); setReason(""); setOperationId(crypto.randomUUID());
    setNumber(next === "threshold" ? String(die.lowStockThreshold) : next === "correct" ? String(die.usableQuantity) : "");
    setPresetId(freePresets[0]?.presetId ?? "");
    setOutcome(die.usableQuantity >= 2 ? "same" : "none");
    setSwitchId(switchDies[0]?.id ?? "");
  }

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const note = reason.trim();
    if (mode !== "assign" && !note) { setMessage(text.reasonRequired); return; }
    const count = parseCount(number);
    if (mode === "threshold" && (count === null || count === die.lowStockThreshold)) { setMessage(text.thresholdInvalid); return; }
    if (mode === "correct" && (count === null || count === die.usableQuantity)) { setMessage(text.quantityInvalid); return; }
    if (mode === "assign" && !presetId) { setMessage(text.noFreePresets); return; }
    const switchDie = switchDies.find((item) => item.id === switchId);
    if (mode === "damaged" && outcome === "switch" && !switchDie) { setMessage(text.noSwitchDies); return; }
    setBusy(true); setMessage("");
    const base = { dieId: die.id, expectedVersion: die.version, operationId };
    try {
      if (mode === "archive") await provider.setArchived({ id: die.id, expectedVersion: die.version, archived: !die.archived, reason: note });
      else if (mode === "threshold" && count !== null) await provider.setThreshold({ id: die.id, expectedVersion: die.version, threshold: count, reason: note });
      else if (mode === "correct" && count !== null) await provider.correctQuantity({ ...base, newQuantity: count, reason: note });
      else if (mode === "assign") await provider.assignPlate({ ...base, presetId });
      else if (mode === "remove") await provider.removePlate({ ...base, reason: note });
      else await provider.replaceDamagedPlate({ ...base, reason: note, outcome, switchDieId: outcome === "switch" ? switchDie?.id ?? null : null,
        switchExpectedVersion: outcome === "switch" ? switchDie?.version ?? null : null });
      setMode("none"); setReason("");
      await onChanged();
    } catch (error) {
      const code = error instanceof DieOperationError ? error.code : "FAILED";
      setMessage(code === "PERMISSION_DENIED" && (mode === "threshold" || mode === "correct") ? text.needsMfa : code === "FAILED" ? text.uncertain : errorMessage(text, error));
    } finally { setBusy(false); }
  }

  const submitLabel = mode === "archive" ? (die.archived ? text.restore : text.archive) : mode === "assign" ? text.assign : mode === "damaged" ? text.confirmDiscard : text.confirm;
  return <div className="dl-details">
    <div className="dl-card-actions">
      {canOperate && !die.archived && !preset && die.usableQuantity >= 1 && <button type="button" className="dl-button" disabled={busy} onClick={() => { open("assign"); }}>{text.assignPlate}</button>}
      {canOperate && preset && <button type="button" className="dl-button" disabled={busy} onClick={() => { open("remove"); }}>{text.removePlate}</button>}
      {canOperate && preset && !die.archived && die.usableQuantity >= 1 && <button type="button" className="dl-button" disabled={busy} onClick={() => { open("damaged"); }}>{text.damagedPlate}</button>}
      {can("dies.records_manage") && !die.archived && <button type="button" className="dl-button" disabled={busy} onClick={() => { open("correct"); }}>{text.correctQuantity}</button>}
      {can("dies.designs_edit") && <button type="button" className="dl-button" disabled={busy} onClick={() => { open("archive"); }}>{die.archived ? text.restore : text.archive}</button>}
      {can("dies.settings_manage") && !die.archived && <button type="button" className="dl-button" disabled={busy} onClick={() => { open("threshold"); }}>{text.changeThreshold}</button>}
    </div>
    {mode !== "none" && <form className="dl-form" onSubmit={(event) => { void submit(event); }}>
      {mode === "archive" && !die.archived && preset && <p className="dl-notice" role="note">{text.archiveClearsPreset} <strong>{preset.presetLabel}</strong></p>}
      {mode === "threshold" && <label className="dl-field"><span>{text.newThreshold}</span><input inputMode="numeric" value={number} onChange={(event) => { setNumber(event.target.value); }} /></label>}
      {mode === "correct" && <label className="dl-field"><span>{text.newQuantity}</span><input inputMode="numeric" value={number} onChange={(event) => { setNumber(event.target.value); }} /></label>}
      {mode === "assign" && (freePresets.length === 0 ? <p>{text.noFreePresets}</p>
        : <label className="dl-field"><span>{text.choosePreset}</span><select value={presetId} onChange={(event) => { setPresetId(event.target.value); }}>
          {freePresets.map((item) => <option key={item.presetId} value={item.presetId}>{item.presetLabel}</option>)}</select></label>)}
      {mode === "damaged" && <>
        <p className="dl-notice" role="note">{text.damagedLead}</p>
        <p className="dl-meta"><span>{text.preset}: <strong>{preset?.presetLabel}</strong></span><span>{text.quantityChange}: <strong>{die.usableQuantity} → {die.usableQuantity - 1}</strong></span></p>
        <fieldset className="dl-fieldset"><legend>{text.outcome}</legend>
          <label className="dl-check"><input type="radio" name="outcome" value="same" disabled={die.usableQuantity < 2} checked={outcome === "same"} onChange={() => { setOutcome("same"); }} />
            {die.usableQuantity < 2 ? text.outcomeSameDisabled : text.outcomeSame}</label>
          <label className="dl-check"><input type="radio" name="outcome" value="none" checked={outcome === "none"} onChange={() => { setOutcome("none"); }} /> {text.outcomeNone}</label>
          <label className="dl-check"><input type="radio" name="outcome" value="switch" disabled={switchDies.length === 0} checked={outcome === "switch"} onChange={() => { setOutcome("switch"); }} />
            {switchDies.length === 0 ? text.noSwitchDies : text.outcomeSwitch}</label>
          {outcome === "switch" && <label className="dl-field"><span>{text.switchDie}</span><select value={switchId} onChange={(event) => { setSwitchId(event.target.value); }}>
            {switchDies.map((item) => <option key={item.id} value={item.id}>{item.name} · {text.wink} {item.winkNumber} · {item.usableQuantity}</option>)}</select></label>}
        </fieldset>
      </>}
      {mode !== "assign" && <label className="dl-field"><span>{text.reason}</span><input value={reason} maxLength={500} onChange={(event) => { setReason(event.target.value); }} /></label>}
      <div className="dl-card-actions">
        <button type="submit" className="dl-button dl-primary" disabled={busy || (mode === "assign" && freePresets.length === 0)}>{submitLabel}</button>
        <button type="button" className="dl-button" disabled={busy} onClick={() => { setMode("none"); setMessage(""); }}>{text.cancel}</button>
      </div>
    </form>}
    {message && <p role="alert" className="dl-error">{message}</p>}
    <DieFiles dieId={die.id} archivedDie={die.archived} provider={provider} canEdit={can("dies.designs_edit")} onChanged={() => { setHistoryTick((tick) => tick + 1); }} />
    <h3>{text.history}</h3>
    {historyFailed && <p role="alert" className="dl-error">{text.loadFailed}</p>}
    {history?.length === 0 && <p>{text.historyEmpty}</p>}
    {history && history.length > 0 && <ol className="dl-history">
      {history.map((entry, index) => <li key={`${entry.createdAt}-${String(index)}`}>
        <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString(locale)}</time>
        <strong>{text.actionNames[entry.action] ?? entry.action}</strong>
        {entry.entryKind === "quantity" && <span>{entry.quantityBefore} → {entry.quantityAfter}</span>}
        {entry.entryKind === "order" && entry.quantityAfter !== null && <span>{entry.quantityBefore !== null && entry.quantityBefore !== entry.quantityAfter
          ? `${String(entry.quantityBefore)} → ` : ""}{entry.quantityAfter}</span>}
        {entry.action === "threshold" && <span>{entry.thresholdBefore} → {entry.thresholdAfter}</span>}
        <span>{entry.actorName}</span>
        {entry.reason && <span className="dl-reason">{entry.reason}</span>}
      </li>)}
    </ol>}
  </div>;
}
