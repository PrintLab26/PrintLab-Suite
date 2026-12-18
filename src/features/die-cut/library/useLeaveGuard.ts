import { useEffect } from "react";

/**
 * Warns before leaving a page with unstored work (D-205). Covers closing or
 * reloading the tab, and links inside the app: the click is checked in the
 * capture phase, before the router handles it. Browser back/forward buttons
 * are not intercepted; the HashRouter in use has no navigation blocking.
 */
export function useLeaveGuard(active: boolean, message: string): void {
  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")) return;
      const raw = link.getAttribute("href") ?? "";
      if ((raw.startsWith("#") && !raw.startsWith("#/")) || link.href === window.location.href) return;
      if (!window.confirm(message)) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => { window.removeEventListener("beforeunload", onBeforeUnload); document.removeEventListener("click", onClick, true); };
  }, [active, message]);
}
