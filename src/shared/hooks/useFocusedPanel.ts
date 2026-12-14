import { useEffect, useRef } from "react";

/** Bring an existing editor or review panel into view when its target changes. */
export function useFocusedPanel<T extends HTMLElement>(target: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!target || !ref.current) return;
    // Some non-browser test environments do not implement scrollIntoView.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    ref.current.scrollIntoView?.({ block: "start", behavior: "auto" });
    ref.current.focus({ preventScroll: true });
  }, [target]);
  return ref;
}
