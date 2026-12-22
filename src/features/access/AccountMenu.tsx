import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useI18n } from "../../shared/i18n/I18nContext";
import { listOfflineMovements } from "../inventory/offlineStore";
import { useAccountStatus } from "./accountStatusContext";

type Pending = "none" | "this-device" | "everywhere";

async function hasUnsyncedMovements() {
  try {
    const queue = await listOfflineMovements();
    return queue.some((item) => item.syncStatus !== "synced" && item.syncStatus !== "cancelled");
  } catch {
    return false;
  }
}

/**
 * Top-bar account control (D-208): Sign in when signed out; otherwise the
 * account name with My sessions and both sign-out choices.
 */
export function AccountMenu() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { status, adapter, markSignedOut } = useAccountStatus();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState<Pending>("none");
  const [unsyncedReview, setUnsyncedReview] = useState<Pending>("none");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointer);
    return () => { document.removeEventListener("pointerdown", onPointer); };
  }, [open]);

  function close() {
    setOpen(false);
    setConfirming("none");
    setUnsyncedReview("none");
    setFailed(false);
  }

  if (status.kind !== "signed-in") {
    if (status.kind === "checking") return null;
    return <Link className="account-sign-in" to="/sign-in">{t("account.signIn")}</Link>;
  }

  async function request(scope: Exclude<Pending, "none">) {
    if (await hasUnsyncedMovements()) { setUnsyncedReview(scope); return; }
    if (scope === "everywhere") { setConfirming("everywhere"); return; }
    await signOut(scope);
  }

  async function signOut(scope: Exclude<Pending, "none">) {
    if (!adapter) return;
    setBusy(true);
    setFailed(false);
    try {
      if (scope === "everywhere") await adapter.signOutAll();
      else await adapter.signOutCurrent();
      close();
      markSignedOut();
      void navigate("/sign-in");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="account-menu"
      ref={containerRef}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          close();
          buttonRef.current?.focus();
        }
      }}
    >
      <button
        ref={buttonRef}
        className="account-menu-button"
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => { if (open) close(); else setOpen(true); }}
      >
        <span className="account-menu-label">{t("account.signedInAs")}</span>
        <span className="account-menu-name">{status.account.displayName}</span>
      </button>
      {open ? (
        <div className="account-menu-panel" id={menuId}>
          <p className="account-menu-username">@{status.account.username}</p>
          {unsyncedReview !== "none" ? (
            <div role="alertdialog" aria-labelledby={`${menuId}-unsynced`}>
              <p id={`${menuId}-unsynced`}>{t("account.unsyncedWarning")}</p>
              <div className="confirmation-actions">
                <button type="button" onClick={() => { setUnsyncedReview("none"); }}>{t("management.cancel")}</button>
                <button
                  className="danger-action"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const scope = unsyncedReview;
                    setUnsyncedReview("none");
                    if (scope === "everywhere") setConfirming("everywhere");
                    else void signOut("this-device");
                  }}
                >
                  {t("account.signOutAnyway")}
                </button>
              </div>
            </div>
          ) : confirming === "everywhere" ? (
            <div role="alertdialog" aria-labelledby={`${menuId}-everywhere`}>
              <p id={`${menuId}-everywhere`}>{t("account.signOutEverywhereConfirm")}</p>
              <div className="confirmation-actions">
                <button type="button" onClick={() => { setConfirming("none"); }}>{t("management.cancel")}</button>
                <button className="danger-action" type="button" disabled={busy} onClick={() => { void signOut("everywhere"); }}>
                  {t("account.signOutEverywhere")}
                </button>
              </div>
            </div>
          ) : (
            <ul className="account-menu-actions">
              <li><Link to="/account/sessions" onClick={close}>{t("account.mySessions")}</Link></li>
              <li><button type="button" disabled={busy} onClick={() => { void request("this-device"); }}>{t("account.signOutThisDevice")}</button></li>
              <li><button type="button" disabled={busy} onClick={() => { void request("everywhere"); }}>{t("account.signOutEverywhere")}</button></li>
            </ul>
          )}
          {failed ? <p className="form-error" role="alert">{t("account.signOutFailed")}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
