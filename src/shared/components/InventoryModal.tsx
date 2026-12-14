import { useEffect, useRef, type ReactNode, type SyntheticEvent } from "react";

/** Native modal keeps the catalogue inert and returns focus to its opener. */
export function InventoryModal({ title, busy, onClose, returnFocus, children }: {
  title: string;
  busy: boolean;
  onClose: () => void;
  returnFocus?: HTMLElement | null;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnFocusRef = useRef(returnFocus);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = returnFocusRef.current ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", ""); // DOM test environments lack the native dialog API.
    (dialog.querySelector<HTMLElement>("input:not([type=hidden]):not(:disabled), select:not(:disabled), textarea:not(:disabled)") ?? dialog.querySelector<HTMLElement>("button:not(:disabled)"))?.focus({ preventScroll: true });
    return () => {
      if (typeof dialog.close === "function" && dialog.open) dialog.close();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);

  function cancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    if (!busy) onClose();
  }

  return <dialog ref={dialogRef} className="inventory-modal" aria-label={title} aria-modal="true" onCancel={cancel}>{children}</dialog>;
}
