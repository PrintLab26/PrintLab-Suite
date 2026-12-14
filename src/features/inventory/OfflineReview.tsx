import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { listOfflineMovements, offlineCapture, updateOfflineMovement, type OfflineMovement } from "./offlineStore";
import { offlineReviewReason } from "./offlineSync";

export function OfflineReview() {
  const { language } = useI18n();
  const text = (en: string, da: string) => language === "da" ? da : en;
  const [items, setItems] = useState<OfflineMovement[]>([]);
  const [selected, setSelected] = useState<OfflineMovement | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function refresh() { setItems((await listOfflineMovements()).filter(item => item.syncStatus !== "synced" && item.syncStatus !== "cancelled")); }
  useEffect(() => { void Promise.resolve().then(refresh).catch(() => { setError(true); }); }, []);
  async function cancel() {
    if (!selected || busy) return;
    setBusy(true); setError(false);
    try {
      const { data, error: failure } = await getSupabaseBrowserClient().rpc("cancel_offline_movement", { p_capture: offlineCapture(selected) }) as { data: { status: string } | null; error: unknown };
      if (failure || data?.status !== "cancelled") throw new Error("cancel");
      await updateOfflineMovement({ ...selected, syncStatus: "cancelled", syncReason: undefined });
      setSelected(null); await refresh();
    } catch { setError(true); } finally { setBusy(false); }
  }
  return <section><h3>{text("Protected offline review", "Beskyttet offline gennemgang")}</h3>
    <p>{text("Review pending movements stored on this device. Cancellation does not change stock.", "Gennemse afventende bevægelser på denne enhed. Annullering ændrer ikke lageret.")}</p>
    {error ? <p role="alert">{text("Review or cancellation could not be confirmed. The item remains on this device.", "Gennemgang eller annullering kunne ikke bekræftes. Elementet forbliver på denne enhed.")}</p> : null}
    <ul>{items.map(item => <li key={item.operationId}>{item.productName} · {item.action} · {item.count} · {item.capturedAt} · {item.userId} · {item.syncReason ? offlineReviewReason(item.syncReason, language === "da") : text("Pending", "Afventer")} <button type="button" onClick={() => { setSelected(item); }}>{text("Review cancellation", "Gennemse annullering")}</button></li>)}</ul>
    {selected ? <div role="alertdialog" aria-label={text("Confirm cancellation", "Bekræft annullering")}><p>{text("Cancel this pending movement? This cannot be undone.", "Annuller denne afventende bevægelse? Dette kan ikke fortrydes.")}</p><p>{selected.productName} · {selected.action} · {selected.count} · {selected.operationId}</p><button type="button" disabled={busy || !navigator.onLine} onClick={() => { void cancel(); }}>{text("Confirm cancellation", "Bekræft annullering")}</button><button type="button" disabled={busy} onClick={() => { setSelected(null); }}>{text("Back", "Tilbage")}</button></div> : null}
  </section>;
}
