import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { listOfflineMovements, offlineCapture, updateOfflineMovement } from "./offlineStore";

export function offlineSessionId(token: string): string {
  const payload = token.split(".")[1];
  if (!payload) throw new Error("session");
  const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { session_id?: string };
  if (!claims.session_id) throw new Error("session");
  return claims.session_id;
}

let running: Promise<void> | null = null;
export function offlineReviewReason(code: string | undefined, danish: boolean): string {
  const reasons: Record<string, [string, string]> = {
    PRINTLAB_STOCK_UNAVAILABLE: ["Stock is no longer available", "Lageret er ikke længere tilgængeligt"],
    PRINTLAB_OFFLINE_PRODUCT_CHANGED: ["Product details changed", "Produktoplysningerne er ændret"],
    PRINTLAB_OFFLINE_GROUP_CHANGED: ["Roll-length group changed", "Rullelængdegruppen er ændret"],
    PRINTLAB_OFFLINE_ORDER_CHANGED: ["Order details changed", "Ordreoplysningerne er ændret"],
    PRINTLAB_OFFLINE_SESSION_REVIEW: ["The capture session is no longer authorized", "Registreringssessionen er ikke længere godkendt"],
    PRINTLAB_PERMISSION_DENIED: ["The session no longer has access", "Sessionen har ikke længere adgang"],
    PRINTLAB_OPERATION_CONFLICT: ["The operation conflicts with an existing result", "Handlingen er i konflikt med et eksisterende resultat"],
  };
  const reason = code ? reasons[code] : undefined;
  return reason ? reason[danish ? 1 : 0] : danish ? "Bevægelsen kræver gennemgang" : "Movement requires review";
}
export function syncOfflineQueue(): Promise<void> {
  if (running) return running;
  running = (async () => {
    if (!navigator.onLine) return;
    const client = getSupabaseBrowserClient();
    const { data } = await client.auth.getSession();
    if (!data.session) return;
    const user = data.session.user.id; const current = offlineSessionId(data.session.access_token);
    for (const item of await listOfflineMovements()) {
      if (item.userId !== user || item.sessionId !== current || item.syncStatus === "synced" || item.syncStatus === "cancelled" || item.syncStatus === "review") continue;
      const { data: result, error: failure } = await client.rpc("sync_offline_movement", { p_capture: offlineCapture(item) }) as { data: { status: string } | null; error: { code: string; message: string } | null };
      if (!failure && result?.status === "synced") await updateOfflineMovement({ ...item, syncStatus: "synced", syncReason: undefined });
      else if (failure && (failure.code === "22023" || failure.code === "42501" || failure.code === "P0001")) await updateOfflineMovement({ ...item, syncStatus: "review", syncReason: failure.message });
      else throw new Error("sync");
    }
  })().finally(() => { running = null; window.dispatchEvent(new Event("printlab-offline-queue-changed")); });
  return running;
}
