import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { offlineSessionId } from "./offlineSync";
import { listHermaDrafts, updateHermaDraft, type HermaOfflineDraft } from "./hermaOfflineStore";

/** Server authorization and atomicity are mandatory; local state is advisory. */
export async function syncHermaDraft(draftId: string, adoptionReason?: string): Promise<HermaOfflineDraft> {
  if (!navigator.onLine) throw new Error("HERMA_OFFLINE");
  let draft = (await listHermaDrafts()).find(item => item.capture.draftId === draftId);
  if (!draft) throw new Error("HERMA_DRAFT_MISSING");
  if (draft.status === "synced" || draft.status === "cancelled") return draft;
  const client = getSupabaseBrowserClient();
  const { data } = await client.auth.getSession();
  if (!data.session) throw new Error("HERMA_SESSION_REQUIRED");
  const userId = data.session.user.id;
  const sessionId = offlineSessionId(data.session.access_token);
  if (adoptionReason !== undefined) {
    const reason = adoptionReason.trim();
    if (!reason) throw new Error("HERMA_ADOPTION_REASON_REQUIRED");
    if (draft.adoptionId && draft.adoptionReason !== reason) {
      throw new Error("HERMA_ADOPTION_REVIEW_REQUIRED");
    }
    if (!draft.adoptionId) draft = await updateHermaDraft(draftId, {
      adoptionId: crypto.randomUUID(), adoptionReason: reason, adoptionUserId: userId, adoptionSessionId: sessionId,
    });
    else if (draft.adoptionUserId !== userId || draft.adoptionSessionId !== sessionId) {
      // An explicit new review may retry the same operation, never create a new
      // adoption ID. The server serializes by draft and authorizes this session.
      draft = await updateHermaDraft(draftId, { adoptionUserId: userId, adoptionSessionId: sessionId });
    }
  }
  if (draft.adoptionId) {
    if (draft.adoptionUserId !== userId || draft.adoptionSessionId !== sessionId) throw new Error("HERMA_ADOPTION_REVIEW_REQUIRED");
  } else if (draft.capture.userId !== userId || draft.capture.sessionId !== sessionId) {
    return updateHermaDraft(draftId, { status: "review", reviewReason: "PRINTLAB_OFFLINE_SESSION_REVIEW" });
  }
  const { data: result, error } = await client.rpc(draft.capture.newProduct ? "receive_herma_new_width" : "receive_herma_batch", {
    p_capture: draft.capture, p_adoption_id: draft.adoptionId ?? null, p_adoption_reason: draft.adoptionReason ?? null,
  }) as { data: { status?: string; movementIds?: unknown; productId?: unknown } | null; error: { code?: string; message?: string } | null };
  if (!error && result?.status === "synced" && Array.isArray(result.movementIds)
    && result.movementIds.length > 0 && result.movementIds.every(id => Number.isSafeInteger(id) && id > 0)
    && (!draft.capture.newProduct || (typeof result.productId === "string" && /^[0-9a-f-]{36}$/i.test(result.productId)))) {
    return updateHermaDraft(draftId, { status: "synced", movementIds: result.movementIds as number[], createdProductId: typeof result.productId === "string" ? result.productId : undefined, reviewReason: undefined });
  }
  if (error && (error.code?.startsWith("22") || error.code === "42501" || error.code === "P0001")) {
    return updateHermaDraft(draftId, { status: "review", reviewReason: error.message ?? "HERMA_REVIEW_REQUIRED" });
  }
  // An uncertain response is not evidence of failure: keep the original ID and draft for retry.
  throw new Error("HERMA_SYNC_UNCONFIRMED");
}

/** Protected server cancellation fences an in-flight original before replacement. */
export async function cancelHermaDraft(draftId: string, reason: string): Promise<HermaOfflineDraft> {
  if (!navigator.onLine || !reason.trim()) throw new Error("HERMA_REVIEW_REQUIRED");
  const { data, error } = await getSupabaseBrowserClient().rpc("cancel_herma_draft", { p_draft: draftId, p_reason: reason.trim() }) as {
    data: { status?: string; movementIds?: unknown } | null; error: unknown;
  };
  if (error) throw new Error("HERMA_CANCELLATION_UNCONFIRMED");
  if (data?.status === "cancelled") return updateHermaDraft(draftId, { status: "cancelled", reviewReason: undefined });
  if (data?.status === "synced" && Array.isArray(data.movementIds) && data.movementIds.length > 0
    && data.movementIds.every(id => Number.isSafeInteger(id) && id > 0)) {
    return updateHermaDraft(draftId, { status: "synced", movementIds: data.movementIds as number[], reviewReason: undefined });
  }
  throw new Error("HERMA_CANCELLATION_UNCONFIRMED");
}

let running: Promise<void> | null = null;
/** Automatically retry only pending drafts from the same authorized capture session. */
export function syncHermaQueue(): Promise<void> {
  if (running) return running;
  running = (async () => {
    if (!navigator.onLine) return;
    const client = getSupabaseBrowserClient();
    const { data } = await client.auth.getSession();
    if (!data.session) return;
    const user = data.session.user.id; const session = offlineSessionId(data.session.access_token);
    for (const draft of await listHermaDrafts()) {
      if (draft.status !== "pending" || draft.adoptionId || draft.capture.userId !== user || draft.capture.sessionId !== session) continue;
      await syncHermaDraft(draft.capture.draftId);
    }
  })().finally(() => { running = null; window.dispatchEvent(new Event("printlab-herma-queue-changed")); });
  return running;
}
