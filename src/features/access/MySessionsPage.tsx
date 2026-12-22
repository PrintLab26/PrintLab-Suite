import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../../shared/i18n/I18nContext";
import { useAccountStatus } from "./accountStatusContext";
import type { NamedSessionSummary } from "./infrastructure/supabaseAccessAdapter";

function formatDate(value: string, language: "en" | "da") {
  return new Intl.DateTimeFormat(language === "da" ? "da-DK" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

/**
 * Each named user's own sessions (REQUIREMENTS: view own sessions and end one
 * or all). Needs only a sign-in; ending a session only reduces access (D-208).
 */
export function MySessionsPage() {
  const { language, t } = useI18n();
  const { status, adapter, refresh } = useAccountStatus();
  const [sessions, setSessions] = useState<readonly NamedSessionSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [ending, setEnding] = useState<string | null>(null);
  const signedIn = status.kind === "signed-in";

  const load = useCallback(async () => {
    if (!adapter) return;
    try {
      const rows = await adapter.listMySessions();
      setSessions(rows.filter((session) => !session.isRevoked));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [adapter]);

  useEffect(() => {
    if (signedIn) void Promise.resolve().then(load);
  }, [signedIn, load]);

  async function end(sessionReference: string) {
    if (!adapter) return;
    setEnding(sessionReference);
    try {
      await adapter.revokeMySession(sessionReference);
      await load();
    } catch {
      setFailed(true);
    } finally {
      setEnding(null);
      void refresh();
    }
  }

  if (!signedIn) {
    return (
      <section className="management-page">
        <p>{t("account.signInToSeeSessions")}</p>
        <Link to="/sign-in">{t("account.signIn")}</Link>
      </section>
    );
  }

  return (
    <section className="management-page my-sessions" aria-labelledby="my-sessions-title">
      <header className="management-heading">
        <h2 id="my-sessions-title">{t("account.mySessions")}</h2>
        <p>{t("account.mySessionsLead")}</p>
      </header>
      {failed ? <p className="form-error" role="alert">{t("account.sessionsUnavailable")}</p> : null}
      {sessions === null && !failed ? <p role="status">{t("management.loading")}</p> : null}
      {sessions?.length === 0 ? <p>{t("management.noSessions")}</p> : null}
      <ul className="session-list">
        {sessions?.map((session) => (
          <li className="session-row" key={session.sessionReference}>
            <span>
              <strong>{formatDate(session.createdAt, language)}</strong>
              {session.isCurrent ? <span className="session-current"> · {t("account.thisDevice")}</span> : null}
            </span>
            <span>
              {t("account.lastUsed")}: {session.lastRefreshedAt ? formatDate(session.lastRefreshedAt, language) : "—"}
            </span>
            <span>{session.assuranceLevel === "aal2" ? t("account.mfaUsed") : t("account.mfaNotUsed")}</span>
            {!session.isCurrent ? (
              <button type="button" disabled={ending !== null} onClick={() => { void end(session.sessionReference); }}>
                {t("account.endSession")}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
