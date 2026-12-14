import { type SyntheticEvent, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../../shared/i18n/I18nContext";
import { SupabaseAccessAdapter } from "./infrastructure/supabaseAccessAdapter";

export function OwnerEmergencyRecoveryPage() {
  const { t } = useI18n();
  const [username, setUsername] = useState(""); const [packIdentifier, setPackIdentifier] = useState("");
  const [recoveryKey, setRecoveryKey] = useState(""); const [capability, setCapability] = useState<string | null>(null);
  const [password, setPassword] = useState(""); const [confirmation, setConfirmation] = useState("");
  const [state, setState] = useState<"pack" | "password" | "done">("pack"); const [error, setError] = useState(false);
  async function submitPack(event: SyntheticEvent<HTMLFormElement, SubmitEvent>) {
    event.preventDefault(); setError(false);
    try { const result = await new SupabaseAccessAdapter().startOwnerBreakGlass(username, packIdentifier, recoveryKey); setCapability(result.capability); setRecoveryKey(""); setState("password"); }
    catch { setError(true); }
  }
  async function replacePassword(event: SyntheticEvent<HTMLFormElement, SubmitEvent>) {
    event.preventDefault(); setError(false); if (!capability || password !== confirmation) { setError(true); return; }
    try { await new SupabaseAccessAdapter().completeOwnerBreakGlassPassword(capability, password); setCapability(null); setPassword(""); setConfirmation(""); setState("done"); }
    catch { setError(true); }
  }
  return <section className="access-page" aria-labelledby="owner-emergency-title"><div className="access-panel">
    <div className="access-heading"><p className="eyebrow">{t("ownerRecovery.eyebrow")}</p><h2 id="owner-emergency-title">{t("ownerRecovery.title")}</h2><p>{t("ownerRecovery.lead")}</p></div>
    {state === "pack" ? <form className="access-form" onSubmit={(event) => { void submitPack(event); }}>
      <label><span>{t("access.username")}</span><input required autoComplete="username" value={username} onChange={(event) => { setUsername(event.target.value); }} /></label>
      <label><span>{t("ownerRecovery.packIdentifier")}</span><input required autoComplete="off" value={packIdentifier} onChange={(event) => { setPackIdentifier(event.target.value); }} /></label>
      <label><span>{t("ownerRecovery.recoveryKey")}</span><input required type="password" autoComplete="off" value={recoveryKey} onChange={(event) => { setRecoveryKey(event.target.value); }} /></label>
      {error ? <p className="form-error" role="alert">{t("ownerRecovery.genericError")}</p> : null}<button className="primary-action">{t("ownerRecovery.usePack")}</button>
    </form> : null}
    {state === "password" ? <form className="access-form" onSubmit={(event) => { void replacePassword(event); }}>
      <label><span>{t("recovery.newPassword")}</span><input required minLength={15} type="password" autoComplete="new-password" value={password} onChange={(event) => { setPassword(event.target.value); }} /></label>
      <label><span>{t("recovery.confirmPassword")}</span><input required minLength={15} type="password" autoComplete="new-password" value={confirmation} onChange={(event) => { setConfirmation(event.target.value); }} /></label>
      {error ? <p className="form-error" role="alert">{t("ownerRecovery.genericError")}</p> : null}<button className="primary-action">{t("recovery.submit")}</button>
    </form> : null}
    {state === "done" ? <div role="status"><p>{t("ownerRecovery.passwordDone")}</p><Link className="primary-action access-management-link" to="/sign-in">{t("ownerRecovery.continueSignIn")}</Link></div> : null}
  </div></section>;
}
