import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import { useI18n } from "../../shared/i18n/I18nContext";
import {
  AccessManagementError,
  type ManagedSessionSummary,
  type ManagedUserSummary,
  type PermissionDefinition,
  SupabaseAccessAdapter,
  type IdentityVerificationMethod,
  type PasswordResetReveal,
  type ManagedMfaFactor,
} from "./infrastructure/supabaseAccessAdapter";

function formatDate(value: string, language: "en" | "da") {
  return new Intl.DateTimeFormat(language === "da" ? "da-DK" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

/**
 * Protected owner administration. The database remains authoritative for all
 * lockout safeguards; client-side confirmations only make the consequences clear.
 */
export function AccessManagementPage() {
  const { language, t } = useI18n();
  const adapter = useMemo(() => {
    try {
      return new SupabaseAccessAdapter();
    } catch {
      return null;
    }
  }, []);
  const [users, setUsers] = useState<readonly ManagedUserSummary[]>([]);
  const [sessions, setSessions] = useState<readonly ManagedSessionSummary[]>([]);
  const [permissionDefinitions, setPermissionDefinitions] = useState<readonly PermissionDefinition[]>([]);
  const [selectedUser, setSelectedUser] = useState<ManagedUserSummary | null>(null);
  const [pendingRevocation, setPendingRevocation] = useState<ManagedUserSummary | null>(null);
  const [pendingActiveChange, setPendingActiveChange] = useState<ManagedUserSummary | null>(null);
  const [editingPermissions, setEditingPermissions] = useState<ManagedUserSummary | null>(null);
  const [selectedPermissions, setSelectedPermissions] = useState<readonly string[]>([]);
  const [creatingUser, setCreatingUser] = useState(false);
  const [resettingPassword, setResettingPassword] = useState<ManagedUserSummary | null>(null);
  const [verificationMethod, setVerificationMethod] = useState<IdentityVerificationMethod>("in_person");
  const [passwordResetReveal, setPasswordResetReveal] = useState<PasswordResetReveal | null>(null);
  const [recoveringMfa, setRecoveringMfa] = useState<ManagedUserSummary | null>(null);
  const [recoverableFactors, setRecoverableFactors] = useState<readonly ManagedMfaFactor[]>([]);
  const [selectedLostFactorId, setSelectedLostFactorId] = useState("");
  const [mfaVerificationMethod, setMfaVerificationMethod] = useState<IdentityVerificationMethod | null>(null);
  const mfaDialogRef = useRef<HTMLDivElement>(null);
  const [newUsername, setNewUsername] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newContactEmail, setNewContactEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirmation, setNewPasswordConfirmation] = useState("");
  const [newPermissionCodes, setNewPermissionCodes] = useState<readonly string[]>([]);
  const [operationError, setOperationError] = useState<string | null>(null);
  const newUsernameRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "denied" | "working">(
    adapter ? "loading" : "denied",
  );

  useEffect(() => {
    let active = true;
    if (!adapter) {
      return () => { active = false; };
    }
    void Promise.all([adapter.listManagedUsers(), adapter.listPermissionDefinitions()]).then(([rows, definitions]) => {
      if (!active) return;
      setUsers(rows);
      setPermissionDefinitions(definitions);
      setStatus("ready");
    }).catch(() => {
      if (active) setStatus("denied");
    });
    return () => { active = false; };
  }, [adapter]);

  useEffect(() => {
    if (creatingUser) newUsernameRef.current?.focus();
  }, [creatingUser]);

  useEffect(() => {
    if (!recoveringMfa) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    mfaDialogRef.current?.focus();
    return () => { previousFocus?.focus(); };
  }, [recoveringMfa]);

  async function inspectSessions(user: ManagedUserSummary) {
    if (!adapter) return;
    setSelectedUser(user);
    setSessions([]);
    setStatus("working");
    try {
      setSessions(await adapter.listUserSessions(user.userReference));
      setStatus("ready");
    } catch {
      setStatus("denied");
    }
  }

  async function confirmRevocation() {
    if (!adapter || !pendingRevocation) return;
    setStatus("working");
    try {
      await adapter.revokeUserSessions(pendingRevocation.userReference);
      setSessions([]);
      setSelectedUser(null);
      setPendingRevocation(null);
      const refreshedUsers = await adapter.listManagedUsers();
      setUsers(refreshedUsers);
      setStatus("ready");
    } catch {
      setStatus("denied");
    }
  }

  async function refreshUsers() {
    if (!adapter) return;
    setUsers(await adapter.listManagedUsers());
  }

  function showOperationError(error: unknown) {
    const key = error instanceof AccessManagementError
      ? `management.error.${error.code}` as const
      : "management.error.MANAGEMENT_OPERATION_FAILED" as const;
    setOperationError(t(key));
  }

  async function confirmActiveChange() {
    if (!adapter || !pendingActiveChange) return;
    setStatus("working");
    setOperationError(null);
    try {
      await adapter.setManagedUserActive(pendingActiveChange.userReference, !pendingActiveChange.isActive);
      await refreshUsers();
      setPendingActiveChange(null);
    } catch (error) {
      showOperationError(error);
    } finally {
      setStatus("ready");
    }
  }

  function openPermissionEditor(user: ManagedUserSummary) {
    setEditingPermissions(user);
    setSelectedPermissions(user.permissionCodes);
    setOperationError(null);
  }

  function togglePermission(code: string) {
    setSelectedPermissions((current) => current.includes(code)
      ? current.filter((item) => item !== code)
      : [...current, code].sort());
  }

  function toggleNewPermission(code: string) {
    setNewPermissionCodes((current) => current.includes(code)
      ? current.filter((item) => item !== code)
      : [...current, code].sort());
  }

  function resetCreateForm() {
    setCreatingUser(false);
    setNewUsername("");
    setNewDisplayName("");
    setNewContactEmail("");
    setNewPassword("");
    setNewPasswordConfirmation("");
    setNewPermissionCodes([]);
  }

  async function submitNewUser(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!adapter) return;
    setOperationError(null);
    if (newPassword !== newPasswordConfirmation) {
      showOperationError(new AccessManagementError("PASSWORD_CONFIRMATION_MISMATCH"));
      return;
    }
    setStatus("working");
    try {
      await adapter.createManagedUser({
        username: newUsername,
        displayName: newDisplayName,
        contactEmail: newContactEmail,
        password: newPassword,
        permissionCodes: newPermissionCodes,
      });
      await refreshUsers();
      resetCreateForm();
    } catch (error) {
      showOperationError(error);
    } finally {
      setStatus("ready");
    }
  }

  async function savePermissions() {
    if (!adapter || !editingPermissions) return;
    setStatus("working");
    setOperationError(null);
    try {
      await adapter.replaceManagedUserPermissions(editingPermissions.userReference, selectedPermissions);
      await refreshUsers();
      setEditingPermissions(null);
    } catch (error) {
      showOperationError(error);
    } finally {
      setStatus("ready");
    }
  }

  function closePasswordReset() {
    setResettingPassword(null);
    setPasswordResetReveal(null);
    setVerificationMethod("in_person");
  }

  async function startPasswordReset() {
    if (!adapter || !resettingPassword) return;
    setStatus("working");
    setOperationError(null);
    try {
      const reveal = await adapter.startPasswordReset(resettingPassword.userReference, verificationMethod);
      setPasswordResetReveal(reveal);
      await refreshUsers();
    } catch (error) {
      showOperationError(error);
    } finally {
      setStatus("ready");
    }
  }

  async function openMfaRecovery(user: ManagedUserSummary) {
    if (!adapter) return;
    setStatus("working");
    setOperationError(null);
    try {
      const factors = await adapter.listManagedMfaFactors(user.userReference);
      setRecoveringMfa(user);
      setRecoverableFactors(factors);
      setSelectedLostFactorId("");
      setMfaVerificationMethod(null);
    } catch (error) {
      showOperationError(error);
    } finally {
      setStatus("ready");
    }
  }

  function closeMfaRecovery() {
    setRecoveringMfa(null);
    setRecoverableFactors([]);
    setSelectedLostFactorId("");
    setMfaVerificationMethod(null);
  }

  async function startMfaRecovery() {
    if (!adapter || !recoveringMfa || !selectedLostFactorId || !mfaVerificationMethod) return;
    setStatus("working");
    setOperationError(null);
    try {
      await adapter.startMfaRecovery(recoveringMfa.userReference, selectedLostFactorId, mfaVerificationMethod);
      closeMfaRecovery();
      await refreshUsers();
    } catch (error) {
      showOperationError(error);
    } finally {
      setStatus("ready");
    }
  }

  return (
    <section className="management-page" aria-labelledby="management-title">
      <div className="environment-note" role="note">{t("access.developmentNote")}</div>
      <div className="management-toolbar">
        <header className="management-heading">
          <p className="eyebrow">{t("management.eyebrow")}</p>
          <h2 id="management-title">{t("management.title")}</h2>
          <p>{t("management.lead")}</p>
        </header>
        {status === "ready" || status === "working" ? (
          <button className="primary-action" type="button" onClick={() => { setCreatingUser(true); setOperationError(null); }}>
            {t("management.createUser")}
          </button>
        ) : null}
      </div>

      {status === "loading" ? <p role="status">{t("management.loading")}</p> : null}
      {status === "denied" ? <p className="form-error" role="alert">{t("management.denied")}</p> : null}
      {operationError && !creatingUser && !recoveringMfa ? <p className="form-error" role="alert">{operationError}</p> : null}

      {status !== "loading" && status !== "denied" ? (
        <div className="management-grid">
          <div className="user-list" aria-label={t("management.userList") }>
            {users.map((user) => (
              <article className="user-card" key={user.userReference}>
                <div>
                  <h3>{user.displayName}</h3>
                  <p>@{user.username} · {user.isActive ? t("management.active") : t("management.inactive")}</p>
                  <p>{t("management.sessions")}: {user.activeSessionCount}</p>
                  <p className="permission-list">{user.permissionCodes.join(", ") || t("management.noPermissions")}</p>
                </div>
                <div className="user-actions">
                  <button type="button" onClick={() => { void inspectSessions(user); }}>{t("management.inspect")}</button>
                  <button type="button" onClick={() => { openPermissionEditor(user); }}>{t("management.editPermissions")}</button>
                  <button type="button" onClick={() => { setResettingPassword(user); setPasswordResetReveal(null); setOperationError(null); }}>
                    {t("management.resetPassword")}
                  </button>
                  <button type="button" onClick={() => { void openMfaRecovery(user); }}>
                    {t("management.recoverMfa")}
                  </button>
                  <button
                    className={user.isActive ? "danger-action" : undefined}
                    type="button"
                    onClick={() => { setPendingActiveChange(user); setOperationError(null); }}
                  >
                    {user.isActive ? t("management.deactivate") : t("management.activate")}
                  </button>
                  {user.activeSessionCount > 0 ? (
                    <button className="danger-action" type="button" onClick={() => { setPendingRevocation(user); }}>
                      {t("management.revoke")}
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>

          <aside className="session-panel" aria-live="polite">
            <h3>{selectedUser ? `${t("management.sessionTitle")}: ${selectedUser.displayName}` : t("management.sessionTitle")}</h3>
            {!selectedUser ? <p>{t("management.selectUser")}</p> : null}
            {selectedUser && sessions.length === 0 && status === "ready" ? <p>{t("management.noSessions")}</p> : null}
            {sessions.map((session) => (
              <div className="session-row" key={session.sessionReference}>
                <strong>{session.assuranceLevel.toUpperCase()}</strong>
                <span>{formatDate(session.createdAt, language)}</span>
                <span>{session.isRevoked ? t("management.revoked") : t("management.available")}</span>
              </div>
            ))}
          </aside>
        </div>
      ) : null}

      {pendingRevocation ? (
        <div className="confirmation-panel" role="alertdialog" aria-labelledby="revoke-title" aria-modal="true">
          <h3 id="revoke-title">{t("management.confirmTitle")}</h3>
          <p>{t("management.confirmBody").replace("{name}", pendingRevocation.displayName)}</p>
          <div className="confirmation-actions">
            <button type="button" onClick={() => { setPendingRevocation(null); }}>{t("management.cancel")}</button>
            <button className="danger-action" type="button" onClick={() => { void confirmRevocation(); }}>{t("management.confirm")}</button>
          </div>
        </div>
      ) : null}

      {pendingActiveChange ? (
        <div className="confirmation-panel" role="alertdialog" aria-labelledby="active-change-title" aria-modal="true">
          <h3 id="active-change-title">
            {pendingActiveChange.isActive ? t("management.deactivateTitle") : t("management.activateTitle")}
          </h3>
          <p>
            {(pendingActiveChange.isActive ? t("management.deactivateBody") : t("management.activateBody"))
              .replace("{name}", pendingActiveChange.displayName)}
          </p>
          <div className="confirmation-actions">
            <button type="button" onClick={() => { setPendingActiveChange(null); }}>{t("management.cancel")}</button>
            <button
              className={pendingActiveChange.isActive ? "danger-action" : undefined}
              type="button"
              disabled={status === "working"}
              onClick={() => { void confirmActiveChange(); }}
            >
              {pendingActiveChange.isActive ? t("management.deactivate") : t("management.activate")}
            </button>
          </div>
        </div>
      ) : null}

      {editingPermissions ? (
        <div className="confirmation-panel permission-editor" role="dialog" aria-labelledby="permission-editor-title" aria-modal="true">
          <h3 id="permission-editor-title">{t("management.permissionTitle").replace("{name}", editingPermissions.displayName)}</h3>
          <p>{t("management.permissionHelp")}</p>
          <div className="permission-options">
            {permissionDefinitions.map((permission) => (
              <label key={permission.code}>
                <input
                  type="checkbox"
                  checked={selectedPermissions.includes(permission.code)}
                  onChange={() => { togglePermission(permission.code); }}
                />
                <span><strong>{permission.code}</strong><small>{permission.description}</small></span>
              </label>
            ))}
          </div>
          <div className="confirmation-actions">
            <button type="button" onClick={() => { setEditingPermissions(null); }}>{t("management.cancel")}</button>
            <button type="button" disabled={status === "working"} onClick={() => { void savePermissions(); }}>
              {t("management.savePermissions")}
            </button>
          </div>
        </div>
      ) : null}

      {creatingUser && (status === "ready" || status === "working") ? (
        <div
          className="confirmation-panel permission-editor"
          role="dialog"
          aria-labelledby="create-user-title"
          aria-describedby="create-user-help"
          aria-modal="true"
          onKeyDown={(event) => { if (event.key === "Escape") resetCreateForm(); }}
        >
          <h3 id="create-user-title">{t("management.createTitle")}</h3>
          <p id="create-user-help">{t("management.createHelp")}</p>
          {operationError ? <p className="form-error" role="alert">{operationError}</p> : null}
          <form className="user-create-form" onSubmit={(event) => { void submitNewUser(event); }}>
            <label>
              <span>{t("management.username")}</span>
              <input ref={newUsernameRef} required autoComplete="off" value={newUsername} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,63}" onChange={(event) => { setNewUsername(event.target.value); }} />
            </label>
            <label>
              <span>{t("management.displayName")}</span>
              <input required autoComplete="off" value={newDisplayName} onChange={(event) => { setNewDisplayName(event.target.value); }} />
            </label>
            <label>
              <span>{t("management.contactEmail")}</span>
              <input type="email" autoComplete="off" value={newContactEmail} onChange={(event) => { setNewContactEmail(event.target.value); }} />
            </label>
            <label>
              <span>{t("management.initialPassword")}</span>
              <input required type="password" minLength={15} autoComplete="new-password" value={newPassword} onChange={(event) => { setNewPassword(event.target.value); }} />
            </label>
            <label>
              <span>{t("management.confirmPassword")}</span>
              <input required type="password" minLength={15} autoComplete="new-password" value={newPasswordConfirmation} onChange={(event) => { setNewPasswordConfirmation(event.target.value); }} />
            </label>
            <fieldset className="permission-options">
              <legend>{t("management.initialPermissions")}</legend>
              {permissionDefinitions.map((permission) => (
                <label key={permission.code}>
                  <input type="checkbox" checked={newPermissionCodes.includes(permission.code)} onChange={() => { toggleNewPermission(permission.code); }} />
                  <span><strong>{permission.code}</strong><small>{permission.description}</small></span>
                </label>
              ))}
            </fieldset>
            <div className="confirmation-actions">
              <button type="button" onClick={resetCreateForm}>{t("management.cancel")}</button>
              <button className="primary-action" type="submit" disabled={status === "working"}>{t("management.createUser")}</button>
            </div>
          </form>
        </div>
      ) : null}

      {resettingPassword ? (
        <div className="confirmation-panel permission-editor" role="dialog" aria-labelledby="password-reset-title" aria-modal="true">
          <h3 id="password-reset-title">{t("reset.title").replace("{name}", resettingPassword.displayName)}</h3>
          {!passwordResetReveal ? (
            <>
              <p>{t("reset.identityHelp")}</p>
              {operationError ? <p className="form-error" role="alert">{operationError}</p> : null}
              <fieldset className="verification-options">
                <legend>{t("reset.verificationLegend")}</legend>
                <label><input type="radio" name="verification-method" checked={verificationMethod === "in_person"} onChange={() => { setVerificationMethod("in_person"); }} /> {t("reset.inPerson")}</label>
                <label><input type="radio" name="verification-method" checked={verificationMethod === "known_phone"} onChange={() => { setVerificationMethod("known_phone"); }} /> {t("reset.knownPhone")}</label>
              </fieldset>
              <p className="reset-warning">{t("reset.warning")}</p>
              <div className="confirmation-actions">
                <button type="button" onClick={closePasswordReset}>{t("management.cancel")}</button>
                <button className="danger-action" type="button" disabled={status === "working"} onClick={() => { void startPasswordReset(); }}>{t("reset.confirm")}</button>
              </div>
            </>
          ) : (
            <div className="temporary-password-reveal" role="status">
              <p>{t("reset.revealHelp")}</p>
              <output className="temporary-password" aria-label={t("reset.temporaryPassword")}>{passwordResetReveal.temporaryPassword}</output>
              <p>{t("reset.expires").replace("{date}", formatDate(passwordResetReveal.expiresAt, language))}</p>
              <p>{t("reset.onceOnly")}</p>
              <div className="confirmation-actions">
                <button className="primary-action" type="button" onClick={closePasswordReset}>{t("reset.close")}</button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {recoveringMfa ? (
        <div
          ref={mfaDialogRef}
          tabIndex={-1}
          className="confirmation-panel permission-editor"
          role="dialog"
          aria-labelledby="mfa-recovery-title"
          aria-modal="true"
          onKeyDown={(event) => {
            if (event.key === "Escape" && status !== "working") {
              event.preventDefault();
              closeMfaRecovery();
            }
            if (event.key === "Tab") {
              const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)"));
              const first = controls[0];
              const last = controls.at(-1);
              if (!first || !last) { event.preventDefault(); return; }
              if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) {
                event.preventDefault(); last.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault(); first.focus();
              }
            }
          }}
        >
          <h3 id="mfa-recovery-title">{t("mfaRecovery.ownerTitle").replace("{name}", recoveringMfa.displayName)}</h3>
          <p>{t("mfaRecovery.ownerHelp")}</p>
          {operationError ? <p className="form-error" role="alert">{operationError}</p> : null}
          {recoverableFactors.length ? (
            <fieldset className="verification-options">
              <legend>{t("mfaRecovery.factorLegend")}</legend>
              {recoverableFactors.map((factor) => (
                <label key={factor.id}>
                  <input
                    type="radio"
                    name="lost-factor"
                    checked={selectedLostFactorId === factor.id}
                    onChange={() => { setSelectedLostFactorId(factor.id); }}
                  />
                  {factor.friendlyName || t("mfaRecovery.unnamedFactor")} · {formatDate(factor.createdAt, language)}
                </label>
              ))}
            </fieldset>
          ) : <p className="form-error" role="alert">{t("mfaRecovery.noFactors")}</p>}
          <fieldset className="verification-options">
            <legend>{t("reset.verificationLegend")}</legend>
            <label><input type="radio" name="mfa-verification-method" checked={mfaVerificationMethod === "in_person"} onChange={() => { setMfaVerificationMethod("in_person"); }} /> {t("reset.inPerson")}</label>
            <label><input type="radio" name="mfa-verification-method" checked={mfaVerificationMethod === "known_phone"} onChange={() => { setMfaVerificationMethod("known_phone"); }} /> {t("reset.knownPhone")}</label>
          </fieldset>
          <p className="reset-warning">{t("mfaRecovery.ownerWarning")}</p>
          <div className="confirmation-actions">
            <button type="button" onClick={closeMfaRecovery}>{t("management.cancel")}</button>
            <button className="danger-action" type="button" disabled={status === "working" || !selectedLostFactorId || !mfaVerificationMethod} onClick={() => { void startMfaRecovery(); }}>
              {t("mfaRecovery.ownerConfirm")}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
