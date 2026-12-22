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

type UserFilter = "active" | "inactive" | "all";

/** Display name and username together, so a confirmation names exactly one account (D-208). */
function accountLabel(user: ManagedUserSummary) {
  const name = user.displayName as string | null;
  return name ? `${name} (@${user.username})` : `@${user.username}`;
}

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
  const [selectedReference, setSelectedReference] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<UserFilter>("active");
  const [revocationNotice, setRevocationNotice] = useState<string | null>(null);
  const createErrorRef = useRef<HTMLParagraphElement>(null);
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

  // Bring a create-user error into view next to the button that caused it (defect 1).
  useEffect(() => {
    if (!creatingUser || !operationError) return;
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    createErrorRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [creatingUser, operationError]);

  // Counts change when people sign in elsewhere; reload when the owner returns to the tab (defect 3).
  useEffect(() => {
    if (!adapter) return;
    const reload = () => {
      if (document.visibilityState !== "visible") return;
      void adapter.listManagedUsers().then(setUsers).catch(() => { /* Keep the current list. */ });
    };
    window.addEventListener("focus", reload);
    document.addEventListener("visibilitychange", reload);
    return () => {
      window.removeEventListener("focus", reload);
      document.removeEventListener("visibilitychange", reload);
    };
  }, [adapter]);

  const selectedUser = users.find((user) => user.userReference === selectedReference) ?? null;
  const normalizedQuery = query.trim().toLowerCase();
  const visibleUsers = users.filter((user) =>
    (filter === "all" || (filter === "active") === user.isActive)
    && (!normalizedQuery
      // Older inactive accounts can lack a display name; the type does not say so.
      || (user.displayName as string | null ?? "").toLowerCase().includes(normalizedQuery)
      || (user.username as string | null ?? "").toLowerCase().includes(normalizedQuery)));

  useEffect(() => {
    if (!recoveringMfa) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    mfaDialogRef.current?.focus();
    return () => { previousFocus?.focus(); };
  }, [recoveringMfa]);

  async function inspectSessions(user: ManagedUserSummary) {
    if (!adapter) return;
    setSelectedReference(user.userReference);
    setSessions([]);
    setRevocationNotice(null);
    setStatus("working");
    try {
      setSessions(await adapter.listUserSessions(user.userReference));
      setStatus("ready");
    } catch {
      setStatus("denied");
    }
  }

  async function reloadSelectedSessions() {
    if (!adapter || !selectedReference) return;
    try {
      setSessions(await adapter.listUserSessions(selectedReference));
    } catch {
      setSessions([]);
    }
  }

  async function confirmRevocation() {
    if (!adapter || !pendingRevocation) return;
    setStatus("working");
    try {
      const revoked = await adapter.revokeUserSessions(pendingRevocation.userReference);
      setRevocationNotice(revoked > 0
        ? t("management.revokedCount").replace("{count}", String(revoked)).replace("{name}", accountLabel(pendingRevocation))
        : t("management.nothingToRevoke").replace("{name}", accountLabel(pendingRevocation)));
      setPendingRevocation(null);
      setUsers(await adapter.listManagedUsers());
      await reloadSelectedSessions();
      setStatus("ready");
    } catch {
      setStatus("denied");
    }
  }

  async function refreshUsers() {
    if (!adapter) return;
    setUsers(await adapter.listManagedUsers());
    await reloadSelectedSessions();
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
        <>
          <div className="management-filters">
            <label className="management-search">
              <span>{t("management.search")}</span>
              <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); }} />
            </label>
            <div className="management-filter" role="group" aria-label={t("management.filterLabel")}>
              {(["active", "inactive", "all"] as const).map((option) => (
                <button key={option} type="button" aria-pressed={filter === option} onClick={() => { setFilter(option); }}>
                  {t(`management.filter.${option}`)}
                </button>
              ))}
            </div>
            <button type="button" disabled={status === "working"} onClick={() => { void refreshUsers(); }}>{t("management.refresh")}</button>
            <p className="management-count" role="status">
              {t("management.showing").replace("{shown}", String(visibleUsers.length)).replace("{total}", String(users.length))}
            </p>
          </div>
          <div className="management-grid">
            <ul className="user-list" aria-label={t("management.userList")}>
              {visibleUsers.map((user) => (
                <li key={user.userReference}>
                  <button
                    className="user-row"
                    type="button"
                    aria-pressed={user.userReference === selectedReference}
                    onClick={() => { void inspectSessions(user); }}
                  >
                    <span className="user-row-name">{user.displayName as string | null ?? `@${user.username}`}</span>
                    <span className="user-row-meta">@{user.username} · {user.isActive ? t("management.active") : t("management.inactive")}</span>
                    <span className="user-row-meta">
                      {t("management.sessions")}: {user.activeSessionCount} · {t("management.permissionCount").replace("{count}", String(user.permissionCodes.length))}
                    </span>
                  </button>
                </li>
              ))}
              {visibleUsers.length === 0 ? <li><p>{t("management.noMatches")}</p></li> : null}
            </ul>

            <aside className={selectedUser ? "session-panel is-open" : "session-panel"} aria-live="polite" aria-label={t("management.detailsLabel")}>
              {selectedUser ? (
                <>
                  <div className="session-panel-heading">
                    <h3>{selectedUser.displayName}</h3>
                    <button className="session-panel-close" type="button" onClick={() => { setSelectedReference(null); setSessions([]); setRevocationNotice(null); }}>
                      {t("management.close")}
                    </button>
                  </div>
                  <p>@{selectedUser.username} · {selectedUser.isActive ? t("management.active") : t("management.inactive")}</p>
                  {selectedUser.contactEmail ? <p>{selectedUser.contactEmail}</p> : null}
                  <p className="permission-list">{selectedUser.permissionCodes.join(", ") || t("management.noPermissions")}</p>
                  <div className="user-actions">
                    <button type="button" onClick={() => { openPermissionEditor(selectedUser); }}>{t("management.editPermissions")}</button>
                    <button type="button" onClick={() => { setResettingPassword(selectedUser); setPasswordResetReveal(null); setOperationError(null); }}>
                      {t("management.resetPassword")}
                    </button>
                    <button type="button" onClick={() => { void openMfaRecovery(selectedUser); }}>{t("management.recoverMfa")}</button>
                    <button
                      className={selectedUser.isActive ? "danger-action" : undefined}
                      type="button"
                      onClick={() => { setPendingActiveChange(selectedUser); setOperationError(null); }}
                    >
                      {selectedUser.isActive ? t("management.deactivate") : t("management.activate")}
                    </button>
                    {selectedUser.isActive ? (
                      <button className="danger-action" type="button" onClick={() => { setPendingRevocation(selectedUser); setRevocationNotice(null); }}>
                        {t("management.revoke")}
                      </button>
                    ) : null}
                  </div>
                  {revocationNotice ? <p role="status">{revocationNotice}</p> : null}
                  <h4>{t("management.sessionTitle")}</h4>
                  {sessions.length === 0 && status === "ready" ? <p>{t("management.noSessions")}</p> : null}
                  {sessions.map((session) => (
                    <div className="session-row" key={session.sessionReference}>
                      <strong>{session.assuranceLevel.toUpperCase()}</strong>
                      <span>{formatDate(session.createdAt, language)}</span>
                      <span>{session.isRevoked ? t("management.revoked") : t("management.available")}</span>
                    </div>
                  ))}
                </>
              ) : (
                <>
                  <h3>{t("management.sessionTitle")}</h3>
                  <p>{t("management.selectUser")}</p>
                </>
              )}
            </aside>
          </div>
        </>
      ) : null}

      {pendingRevocation ? (
        <div className="confirmation-panel" role="alertdialog" aria-labelledby="revoke-title" aria-modal="true">
          <h3 id="revoke-title">{t("management.confirmTitle")}</h3>
          <p>{t("management.confirmBody").replace("{name}", accountLabel(pendingRevocation))}</p>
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
              .replace("{name}", accountLabel(pendingActiveChange))}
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
          <h3 id="permission-editor-title">{t("management.permissionTitle").replace("{name}", accountLabel(editingPermissions))}</h3>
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
            {operationError ? <p ref={createErrorRef} className="form-error" role="alert">{operationError}</p> : null}
            <div className="confirmation-actions">
              <button type="button" onClick={resetCreateForm}>{t("management.cancel")}</button>
              <button className="primary-action" type="submit" disabled={status === "working"}>{t("management.createUser")}</button>
            </div>
          </form>
        </div>
      ) : null}

      {resettingPassword ? (
        <div className="confirmation-panel permission-editor" role="dialog" aria-labelledby="password-reset-title" aria-modal="true">
          <h3 id="password-reset-title">{t("reset.title").replace("{name}", accountLabel(resettingPassword))}</h3>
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
          <h3 id="mfa-recovery-title">{t("mfaRecovery.ownerTitle").replace("{name}", accountLabel(recoveringMfa))}</h3>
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
