import { useEffect, useState, type ReactNode, type SyntheticEvent } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../../shared/i18n/I18nContext";
import { SupabaseAccessAdapter } from "./infrastructure/supabaseAccessAdapter";

export function ProtectedAccessGate({
  children,
  permissionCode = "users.manage",
}: {
  readonly children: ReactNode;
  readonly permissionCode?: string;
}) {
  const { t } = useI18n();
  const [adapter] = useState(() => { try { return new SupabaseAccessAdapter(); } catch { return null; } });
  const [state, setState] = useState<"loading" | "denied" | "enroll" | "challenge" | "ready">("loading");
  const [factor, setFactor] = useState<{ factorId: string; qrCode: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  const [working, setWorking] = useState(false);
  useEffect(() => {
    let active = true;
    const isActive = () => active;
    async function prepare() {
      if (!adapter) { if (isActive()) setState("denied"); return; }
      try {
        const access = await adapter.getProtectedAccessState(permissionCode);
        if (!isActive()) return;
        if (access !== "challenge") { setState(access); return; }
        const factors = await adapter.listVerifiedTotpFactors();
        if (!isActive()) return;
        const verifiedFactor = factors.at(0);
        const enrollment = verifiedFactor
          ? { factorId: verifiedFactor.id, qrCode: "", secret: "" }
          : await adapter.enrollTotp(`PrintLab Suite ${crypto.randomUUID()}`);
        if (isActive()) { setFactor(enrollment); setState(verifiedFactor ? "challenge" : "enroll"); }
      } catch { if (isActive()) setState("denied"); }
    }
    void prepare();
    return () => { active = false; };
  }, [adapter, permissionCode]);
  async function verify(event: SyntheticEvent<HTMLFormElement, SubmitEvent>) {
    event.preventDefault();
    if (!adapter || !factor) return;
    setWorking(true); setError(false);
    try {
      await adapter.verifyTotp(factor.factorId, code);
      setCode("");
      setState(await adapter.getProtectedAccessState(permissionCode) === "ready" ? "ready" : "denied");
    } catch { setError(true); } finally { setWorking(false); }
  }
  if (state === "ready") return <>{children}</>;
  if (state === "loading") return <p role="status">{t("protectedAccess.loading")}</p>;
  if (state === "denied") return <section className="access-page"><p role="alert">{t("protectedAccess.denied")}</p><Link to="/sign-in">{t("access.title")}</Link></section>;
  return <section className="access-page"><div className="access-panel">
    <h2>{t(state === "enroll" ? "access.enrollTitle" : "access.mfaTitle")}</h2>
    <p>{t(state === "enroll" ? "access.enrollLead" : "access.mfaLead")}</p>
    {state === "enroll" && factor?.qrCode ? <div className="totp-enrollment">
      <img src={factor.qrCode} alt="" /><p><strong>{t("access.enrollSecret")}:</strong> <code>{factor.secret}</code></p>
    </div> : null}
    <form className="access-form" onSubmit={(event) => { void verify(event); }}>
      <label><span>{t("access.mfaCode")}</span><input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required value={code} onChange={(event) => { setCode(event.target.value.trim()); }} /></label>
      {error ? <p className="form-error" role="alert">{t("protectedAccess.invalidCode")}</p> : null}
      <button className="primary-action" disabled={working} type="submit">{t("access.mfaVerify")}</button>
    </form>
  </div></section>;
}
