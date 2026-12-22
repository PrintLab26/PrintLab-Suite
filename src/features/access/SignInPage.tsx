import { type SyntheticEvent, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../../shared/components/Icon";
import { useI18n } from "../../shared/i18n/I18nContext";
import { useAccountStatus, useHasPermission } from "./accountStatusContext";
import { SupabaseAccessAdapter } from "./infrastructure/supabaseAccessAdapter";

type Step = "credentials" | "enroll" | "challenge" | "complete" | "recovery" | "recovered"
  | "mfa-recovery-challenge" | "mfa-recovery-enroll" | "mfa-recovered"
  | "owner-recovery-enroll" | "owner-recovery-pack" | "owner-recovered";

interface Enrollment {
  readonly factorId: string;
  readonly qrCode: string;
  readonly secret: string;
}

export function SignInPage() {
  const { t } = useI18n();
  const { refresh: refreshAccount } = useAccountStatus();
  const canManageUsers = useHasPermission("users.manage");
  const { status: accountStatus } = useAccountStatus();
  const isOwner = accountStatus.kind === "signed-in" && accountStatus.account.isOwner;
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<Step>("credentials");
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [adapter, setAdapter] = useState<SupabaseAccessAdapter | null>(null);
  const [recoveryCapability, setRecoveryCapability] = useState<string | null>(null);
  const [replacementPassword, setReplacementPassword] = useState("");
  const [replacementConfirmation, setReplacementConfirmation] = useState("");
  const [recoveryError, setRecoveryError] = useState<"mismatch" | "rejected" | "failed" | null>(null);
  const [mfaRecoveryCaseId, setMfaRecoveryCaseId] = useState<string | null>(null);
  const [ownerPack, setOwnerPack] = useState<{ packId: string; packIdentifier: string; recoveryKey: string; factorId: string } | null>(null);

  async function submitCredentials(event: SyntheticEvent<HTMLFormElement, SubmitEvent>) {
    event.preventDefault();
    setIsWorking(true);
    setHasError(false);
    try {
      const access = new SupabaseAccessAdapter();
      const result = await access.signInWithUsername(username, password, "named_remote");
      setPassword("");
      setAdapter(access);
      if (result.recoveryRequired) {
        if (result.recoveryKind === "password") {
          setRecoveryCapability(result.recoveryCapability);
          setStep("recovery");
        } else if (result.recoveryKind === "mfa") {
          setMfaRecoveryCaseId(result.recoveryCaseId);
          if (result.remainingFactorRequired) {
            const factors = await access.listVerifiedTotpFactors();
            if (!factors[0]) throw new Error("MFA_RECOVERY_FAILED");
            setEnrollment({ factorId: factors[0].id, qrCode: "", secret: "" });
            setStep("mfa-recovery-challenge");
          } else {
            setEnrollment(await access.enrollRecoveryTotp(result.recoveryCaseId));
            setStep("mfa-recovery-enroll");
          }
        } else {
          setMfaRecoveryCaseId(result.recoveryCaseId);
          setEnrollment(await access.enrollOwnerRecoveryTotp(result.recoveryCaseId));
          setStep("owner-recovery-enroll");
        }
        return;
      }
      if (!result.requiresMfa || result.assuranceLevel === "aal2") {
        setStep("complete");
        void refreshAccount();
        return;
      }
      const factors = await access.listVerifiedTotpFactors();
      if (factors[0]) {
        setEnrollment({ factorId: factors[0].id, qrCode: "", secret: "" });
        setStep("challenge");
      } else {
        setEnrollment(await access.enrollTotp("PrintLab Suite"));
        setStep("enroll");
      }
    } catch {
      setHasError(true);
    } finally {
      setIsWorking(false);
    }
  }

  async function submitReplacementPassword(event: SyntheticEvent<HTMLFormElement, SubmitEvent>) {
    event.preventDefault();
    if (!adapter || !recoveryCapability) return;
    setRecoveryError(null);
    if (replacementPassword !== replacementConfirmation) {
      setRecoveryError("mismatch");
      return;
    }
    setIsWorking(true);
    try {
      await adapter.completePasswordRecovery(recoveryCapability, replacementPassword);
      setRecoveryCapability(null);
      setReplacementPassword("");
      setReplacementConfirmation("");
      setStep("recovered");
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      setRecoveryError(code === "PASSWORD_TOO_SHORT" || code === "PASSWORD_REJECTED" ? "rejected" : "failed");
    } finally {
      setIsWorking(false);
    }
  }

  async function submitAuthenticator(event: SyntheticEvent<HTMLFormElement, SubmitEvent>) {
    event.preventDefault();
    if (!adapter || !enrollment) return;
    setIsWorking(true);
    setHasError(false);
    try {
      if (step === "mfa-recovery-challenge" || step === "mfa-recovery-enroll") {
        if (!mfaRecoveryCaseId) throw new Error("MFA_RECOVERY_FAILED");
        await adapter.verifyRecoveryTotp(mfaRecoveryCaseId, enrollment.factorId, code);
      } else if (step === "owner-recovery-enroll") {
        if (!mfaRecoveryCaseId) throw new Error("RECOVERY_FAILED");
        await adapter.verifyOwnerRecoveryTotp(mfaRecoveryCaseId, enrollment.factorId, code);
      } else {
        await adapter.verifyTotp(enrollment.factorId, code);
      }
      setCode("");
      if (step === "mfa-recovery-challenge") {
        if (!mfaRecoveryCaseId) throw new Error("MFA_RECOVERY_FAILED");
        await adapter.confirmMfaRecoveryFactor(mfaRecoveryCaseId);
        setEnrollment(await adapter.enrollRecoveryTotp(mfaRecoveryCaseId));
        setStep("mfa-recovery-enroll");
      } else if (step === "mfa-recovery-enroll") {
        if (!mfaRecoveryCaseId) throw new Error("MFA_RECOVERY_FAILED");
        await adapter.completeMfaRecovery(mfaRecoveryCaseId, enrollment.factorId);
        setEnrollment(null);
        setMfaRecoveryCaseId(null);
        setStep("mfa-recovered");
      } else if (step === "owner-recovery-enroll") {
        if (!mfaRecoveryCaseId) throw new Error("RECOVERY_FAILED");
        const pack = await adapter.generateOwnerReplacementPack(mfaRecoveryCaseId);
        setOwnerPack({ ...pack, factorId: enrollment.factorId });
        setStep("owner-recovery-pack");
      } else {
        setStep("complete");
        void refreshAccount();
      }
    } catch {
      setHasError(true);
    } finally {
      setIsWorking(false);
    }
  }

  return (
    <section className="access-page" aria-labelledby="access-title">
      <div className="environment-note" role="note">
        <Icon name="shield" />
        <span>{t("access.developmentNote")}</span>
      </div>
      <div className="access-panel">
        <div className="access-heading">
          <p className="eyebrow">{t("access.eyebrow")}</p>
          <h2 id="access-title">
            {step === "owner-recovery-enroll" ? t("ownerRecovery.factorTitle") : step === "owner-recovery-pack" ? t("ownerRecovery.packTitle") : step === "owner-recovered" ? t("ownerRecovery.completeTitle") : step === "enroll" ? t("access.enrollTitle") : step === "challenge" ? t("access.mfaTitle") : step === "mfa-recovery-challenge" ? t("mfaRecovery.challengeTitle") : step === "mfa-recovery-enroll" ? t("mfaRecovery.enrollTitle") : step === "mfa-recovered" ? t("mfaRecovery.completeTitle") : step === "complete" ? t("access.successTitle") : step === "recovery" ? t("recovery.title") : step === "recovered" ? t("recovery.completeTitle") : t("access.title")}
          </h2>
          <p>
            {step === "owner-recovery-enroll" ? t("ownerRecovery.factorLead") : step === "owner-recovery-pack" ? t("ownerRecovery.packLead") : step === "owner-recovered" ? t("ownerRecovery.completeBody") : step === "enroll" ? t("access.enrollLead") : step === "challenge" ? t("access.mfaLead") : step === "mfa-recovery-challenge" ? t("mfaRecovery.challengeLead") : step === "mfa-recovery-enroll" ? t("mfaRecovery.enrollLead") : step === "mfa-recovered" ? t("mfaRecovery.completeBody") : step === "complete" ? t("access.successBody") : step === "recovery" ? t("recovery.lead") : step === "recovered" ? t("recovery.completeBody") : t("access.lead")}
          </p>
        </div>

        {step === "credentials" ? (
          <form className="access-form" onSubmit={(event) => void submitCredentials(event)}>
            <label>
              <span>{t("access.username")}</span>
              <input autoComplete="username" required value={username} onChange={(event) => { setUsername(event.target.value); }} />
            </label>
            <label>
              <span>{t("access.password")}</span>
              <input autoComplete="current-password" minLength={15} required type="password" value={password} onChange={(event) => { setPassword(event.target.value); }} />
            </label>
            {hasError ? <p className="form-error" role="alert">{t("access.genericError")}</p> : null}
            <button className="primary-action" disabled={isWorking} type="submit">
              {isWorking ? t("access.submitting") : t("access.submit")}
            </button>
            <Link className="access-management-link" to="/owner-emergency-recovery">{t("ownerRecovery.openEmergency")}</Link>
          </form>
        ) : null}

        {(step === "enroll" || step === "mfa-recovery-enroll" || step === "owner-recovery-enroll") && enrollment?.qrCode ? (
          <div className="totp-enrollment">
            <img src={enrollment.qrCode} alt="" />
            <p><strong>{t("access.enrollSecret")}:</strong> <code>{enrollment.secret}</code></p>
          </div>
        ) : null}

        {step === "enroll" || step === "challenge" || step === "mfa-recovery-challenge" || step === "mfa-recovery-enroll" || step === "owner-recovery-enroll" ? (
          <form className="access-form" onSubmit={(event) => void submitAuthenticator(event)}>
            <label>
              <span>{t("access.mfaCode")}</span>
              <input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required value={code} onChange={(event) => { setCode(event.target.value.trim()); }} />
            </label>
            {hasError ? <p className="form-error" role="alert">{t("access.genericError")}</p> : null}
            <button className="primary-action" disabled={isWorking} type="submit">{t("access.mfaVerify")}</button>
          </form>
        ) : null}

        {step === "complete" ? (
          // Only offer what this account may open (D-208); the pages still check for themselves.
          canManageUsers || isOwner ? (
            <>
              {canManageUsers ? <Link className="primary-action access-management-link" to="/access-management">{t("access.openManagement")}</Link> : null}
              {isOwner ? <Link className="access-management-link" to="/owner-security">{t("ownerSecurity.open")}</Link> : null}
            </>
          ) : <Link className="primary-action access-management-link" to="/">{t("access.goHome")}</Link>
        ) : null}

        {step === "recovery" ? (
          <form className="access-form" onSubmit={(event) => void submitReplacementPassword(event)}>
            <label>
              <span>{t("recovery.newPassword")}</span>
              <input autoComplete="new-password" minLength={15} required type="password" value={replacementPassword} onChange={(event) => { setReplacementPassword(event.target.value); }} />
            </label>
            <label>
              <span>{t("recovery.confirmPassword")}</span>
              <input autoComplete="new-password" minLength={15} required type="password" value={replacementConfirmation} onChange={(event) => { setReplacementConfirmation(event.target.value); }} />
            </label>
            {recoveryError ? (
              <p className="form-error" role="alert">
                {recoveryError === "mismatch" ? t("recovery.mismatch") : recoveryError === "rejected" ? t("recovery.rejected") : t("recovery.failed")}
              </p>
            ) : null}
            <button className="primary-action" disabled={isWorking} type="submit">
              {isWorking ? t("recovery.submitting") : t("recovery.submit")}
            </button>
          </form>
        ) : null}

        {step === "recovered" ? (
          <button className="primary-action" type="button" onClick={() => { setUsername(""); setStep("credentials"); }}>
            {t("recovery.freshSignIn")}
          </button>
        ) : null}

        {step === "mfa-recovered" ? (
          <button className="primary-action" type="button" onClick={() => { setUsername(""); setStep("credentials"); }}>
            {t("recovery.freshSignIn")}
          </button>
        ) : null}

        {step === "owner-recovery-pack" && ownerPack ? (
          <div className="temporary-password-reveal" role="status">
            <p>{t("ownerRecovery.packWarning")}</p>
            <output className="temporary-password">{ownerPack.packIdentifier}</output>
            <output className="temporary-password">{ownerPack.recoveryKey}</output>
            <button className="primary-action" type="button" onClick={() => { void (async () => {
              if (!adapter || !mfaRecoveryCaseId) return;
              setIsWorking(true);
              try {
                await adapter.confirmOwnerReplacementPack(mfaRecoveryCaseId, ownerPack.factorId, ownerPack.packId);
                setOwnerPack(null); setEnrollment(null); setMfaRecoveryCaseId(null); setStep("owner-recovered");
              } catch { setHasError(true); } finally { setIsWorking(false); }
            })(); }}>{t("ownerRecovery.confirmStored")}</button>
          </div>
        ) : null}

        {step === "owner-recovered" ? (
          <button className="primary-action" type="button" onClick={() => { setUsername(""); setStep("credentials"); }}>
            {t("recovery.freshSignIn")}
          </button>
        ) : null}
      </div>
    </section>
  );
}
