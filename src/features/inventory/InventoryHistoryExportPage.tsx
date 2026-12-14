import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";

export function InventoryHistoryExportPage() {
  const { language } = useI18n();
  const text = (en: string, da: string) => language === "da" ? da : en;
  const [params] = useSearchParams();
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function download() {
    setBusy(true); setError(false);
    try {
      const from = params.get("from") || "";
      const to = params.get("to") || "";
      const end = to ? new Date(to + "T00:00:00") : null;
      if (end) end.setDate(end.getDate() + 1);
      const id = crypto.randomUUID();
      const response = await client.rpc("export_inventory_history", {
        p_product: params.get("product") || null, p_category: params.get("category") || null,
        p_type: params.get("type") || null, p_reason: params.get("reason") || null,
        p_from: from ? new Date(from + "T00:00:00").toISOString() : null,
        p_to: end ? end.toISOString() : null, p_export_id: id,
      });
      if (response.error || typeof response.data !== "string") throw new Error("export");
      const url = URL.createObjectURL(new Blob([response.data], { type: "text/csv;charset=utf-8" }));
      try {
        const link = document.createElement("a"); link.href = url;
        link.download = `printlab-inventory-history-${id}.csv`; link.click();
      } finally { URL.revokeObjectURL(url); }
    } catch { setError(true); } finally { setBusy(false); }
  }
  return <section className="inventory-page">
    <h2>{text("Export movement history", "Eksportér lagerhistorik")}</h2>
    <p>{text("Export all movements matching the filters selected on the history page. This action is recorded in the security audit.", "Eksportér alle lagerbevægelser, der matcher filtrene på historiksiden. Handlingen registreres i sikkerhedsloggen.")}</p>
    <button type="button" disabled={busy} onClick={() => { void download(); }}>{text("Download CSV", "Download CSV")}</button>{" · "}
    <a href="#/inventory/history">{text("Return to history", "Tilbage til historik")}</a>
    {error ? <p role="alert">{text("The export could not be completed. Check your access and filters, then try again.", "Eksporten kunne ikke gennemføres. Kontrollér din adgang og dine filtre, og prøv igen.")}</p> : null}
  </section>;
}
