import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { type AccountStatus, AccountStatusContext } from "./accountStatusContext";
import { SupabaseAccessAdapter } from "./infrastructure/supabaseAccessAdapter";

// Sign-in and owner recovery use sessions that are not yet ordinary sessions.
// Checking there would end a recovery that is still in progress.
const pathsWithoutCheck = ["/sign-in", "/owner-emergency-recovery"];

/**
 * Keeps the shell's view of the signed-in account in step with the database.
 * The access context is unchanged: it returns no row for a revoked, deactivated
 * or otherwise unauthorized session, and the app then says the session ended.
 * A failed check (for example offline) never changes the shown state.
 */
export function AccountStatusProvider({ pathname, children }: { pathname: string; children: ReactNode }) {
  const adapter = useMemo(() => {
    try {
      return new SupabaseAccessAdapter();
    } catch {
      return null;
    }
  }, []);
  const [status, setStatus] = useState<AccountStatus>(adapter ? { kind: "checking" } : { kind: "unavailable" });
  const checkAllowed = !pathsWithoutCheck.includes(pathname);

  const refresh = useCallback(async () => {
    if (!adapter) return;
    try {
      if (!(await adapter.hasStoredSession())) {
        setStatus((previous) => (previous.kind === "ended" ? previous : { kind: "signed-out" }));
        return;
      }
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const account = await adapter.getMyAccount();
      if (account) {
        setStatus({ kind: "signed-in", account });
        return;
      }
      if (!checkAllowed) return;
      await adapter.signOutCurrent().catch(() => { /* The stored sign-in is no longer usable either way. */ });
      setStatus({ kind: "ended" });
    } catch {
      // Keep the previous state: an unreachable check is not a revocation.
    }
  }, [adapter, checkAllowed]);

  useEffect(() => {
    // Deferred so the state update happens in a callback, not in the effect body.
    void Promise.resolve(pathname).then(() => refresh());
  }, [refresh, pathname]);

  useEffect(() => adapter?.onSessionChange(() => { void refresh(); }), [adapter, refresh]);

  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    const onFocus = () => { void refresh(); };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const markSignedOut = useCallback(() => { setStatus({ kind: "signed-out" }); }, []);
  const value = useMemo(() => ({ status, adapter, refresh, markSignedOut }), [status, adapter, refresh, markSignedOut]);
  return <AccountStatusContext.Provider value={value}>{children}</AccountStatusContext.Provider>;
}
