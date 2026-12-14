import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";

export function CriticalIncidentSummary() {
  const { language } = useI18n();
  const text = (en: string, da: string) => language === "da" ? da : en;
  const client = useMemo(() => { try { return getSupabaseBrowserClient(); } catch { return null; } }, []);
  const [authorized, setAuthorized] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [updated, setUpdated] = useState<Date | null>(null);
  const sequence = useRef(0);
  useEffect(() => {
    let active = true;
    const isActive = () => active;
    const activeSequence = sequence;
    async function refresh() {
      const request = ++sequence.current;
      if (!client || !navigator.onLine) { if (active) setUnavailable(true); return; }
      try {
        const access = await client.rpc("get_my_access_context");
        if (!isActive() || request !== sequence.current) return;
        if (access.error) { setUnavailable(true); return; }
        const context = (access.data as { permission_codes: string[]; assurance_level: string }[] | null)?.[0];
        if (!context?.permission_codes.includes("technical.integrations") || context.assurance_level !== "aal2") {
          setAuthorized(false); setCount(null); return;
        }
        setAuthorized(true);
        const result = await client.rpc("open_technical_incident_count");
        if (!isActive() || request !== sequence.current) return;
        if (result.error || typeof result.data !== "number") throw new Error("count");
        setCount(result.data); setUpdated(new Date()); setUnavailable(false);
      } catch { if (active && request === sequence.current) setUnavailable(true); }
    }
    const update = () => { if (document.visibilityState === "visible") void refresh(); };
    const offline = () => { sequence.current++; setUnavailable(true); };
    void refresh(); const timer = window.setInterval(update, 60000);
    window.addEventListener("focus", update); window.addEventListener("online", update); window.addEventListener("offline", offline); document.addEventListener("visibilitychange", update);
    return () => { active = false; activeSequence.current++; window.clearInterval(timer); window.removeEventListener("focus", update); window.removeEventListener("online", update); window.removeEventListener("offline", offline); document.removeEventListener("visibilitychange", update); };
  }, [client]);
  if (!authorized) return null;
  return <section aria-label={text("Critical incident status", "Status for kritiske hændelser")}>
    {unavailable ? <p role="alert">{text("Critical incident status unavailable", "Status for kritiske hændelser er ikke tilgængelig")}</p> : count !== null && count > 0 ? <p role="alert"><strong>{text("Open critical incidents", "Åbne kritiske hændelser")}: {count}</strong> · <Link to="/technical-events">{text("View technical alerts", "Se tekniske alarmer")}</Link></p> : null}
    {unavailable && updated ? <p>{text("Last successful update", "Sidst opdateret")}: {updated.toLocaleString(language === "da" ? "da-DK" : "en-GB")}</p> : null}
  </section>;
}
