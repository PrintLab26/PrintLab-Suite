import { beforeEach, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { addOfflineMovement, listOfflineMovements, type OfflineMovement } from "./offlineStore";
import { addHermaDraft, listHermaDrafts, loadHermaSnapshot, saveHermaSnapshot, updateHermaDraft, type HermaOfflineDraft } from "./hermaOfflineStore";

beforeEach(() => { vi.stubGlobal("indexedDB", new IDBFactory()); });

it("keeps a whole HERMA draft and its preparation while preserving the existing queue", async () => {
  const existing = { operationId: "old-pick", userId: "operator", status: "pending" } as OfflineMovement;
  const draft: HermaOfflineDraft = { status: "pending", capture: { draftId: "draft", preparationId: "prepared", userId: "operator", sessionId: "session", capturedAt: "2026-12-10T00:00:00Z", barcode: "0000000000000", productId: "product", widthMm: 330, productVersion: 1, mappingVersion: 1, orderId: "order", orderVersion: 1, varianceReason: null, rows: [{ metres: 4000, count: 2, orderedCount: 1 }, { metres: 3500, count: 2, orderedCount: 1 }] } };
  await addOfflineMovement(existing);
  await saveHermaSnapshot({ userId: "operator", sessionId: "session", preparationId: "prepared", preparedAt: "2026-12-10T00:00:00Z", mappings: [] });
  await addHermaDraft(draft);
  expect(await listOfflineMovements()).toEqual([existing]);
  expect(await listHermaDrafts()).toEqual([draft]);
  expect((await loadHermaSnapshot("operator", "session"))?.preparationId).toBe("prepared");
  expect(await loadHermaSnapshot("other", "session")).toBeUndefined();
  await expect(addHermaDraft(draft)).rejects.toThrow();
  expect(await listHermaDrafts()).toEqual([draft]);
  await updateHermaDraft("draft", { adoptionId: "adoption", adoptionReason: "reviewed" });
  await expect(updateHermaDraft("draft", { adoptionId: "different" })).rejects.toThrow("already staged");
  await updateHermaDraft("draft", { status: "synced", movementIds: [1, 2] });
  await updateHermaDraft("draft", { status: "review" });
  expect((await listHermaDrafts())[0]).toMatchObject({ status: "synced", movementIds: [1, 2], adoptionId: "adoption", capture: draft.capture });
});
