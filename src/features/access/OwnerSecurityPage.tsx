import { useEffect, useState } from "react";
import { useI18n } from "../../shared/i18n/I18nContext";
import { type BreakGlassPackReveal, SupabaseAccessAdapter } from "./infrastructure/supabaseAccessAdapter";

export function OwnerSecurityPage() {
  const { t } = useI18n(); const [adapter] = useState(() => new SupabaseAccessAdapter());
  const [activeIdentifier, setActiveIdentifier] = useState<string | null>(null);
  const [reveal, setReveal] = useState<BreakGlassPackReveal | null>(null); const [error, setError] = useState(false);
  const [statusUnknown, setStatusUnknown] = useState(true);
  useEffect(() => { void adapter.getOwnerBreakGlassStatus().then((status) => { setActiveIdentifier(status?.packIdentifier ?? null); setStatusUnknown(false); }).catch(() => { setStatusUnknown(true); setError(true); }); }, [adapter]);
  async function generate() { setError(false); try { setReveal(await adapter.generateOwnerBreakGlassPack()); setActiveIdentifier(null); } catch { setActiveIdentifier(null); setStatusUnknown(true); setError(true); } }
  async function confirm() { if (!reveal) return; setError(false); try { await adapter.confirmOwnerBreakGlassPack(reveal.packId); setActiveIdentifier(reveal.packIdentifier); setReveal(null); } catch { setError(true); } }
  return <section className="management-page" aria-labelledby="owner-security-title"><header className="management-heading">
    <p className="eyebrow">{t("ownerSecurity.eyebrow")}</p><h2 id="owner-security-title">{t("ownerSecurity.title")}</h2><p>{t("ownerSecurity.lead")}</p>
  </header>{error ? <p className="form-error" role="alert">{t("ownerRecovery.genericError")}</p> : null}
    <div className="session-panel"><h3>{t("ownerSecurity.activePack")}</h3><p>{statusUnknown ? t("ownerSecurity.statusUnknown") : activeIdentifier ?? t("ownerSecurity.noPack")}</p>
      {activeIdentifier && !reveal ? <p>{t("ownerSecurity.replaceWarning")}</p> : null}
      {!reveal && !statusUnknown ? <button className="primary-action" type="button" onClick={() => void generate()}>{activeIdentifier ? t("ownerSecurity.replace") : t("ownerSecurity.generate")}</button> : null}
      {reveal ? <div className="temporary-password-reveal" role="status"><p>{t("ownerRecovery.packLead")}</p>
        <output className="temporary-password">{reveal.packIdentifier}</output><output className="temporary-password">{reveal.recoveryKey}</output>
        <button className="primary-action" type="button" onClick={() => void confirm()}>{t("ownerRecovery.confirmStored")}</button></div> : null}
    </div></section>;
}
