import { beforeEach, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { addHermaDraft, listHermaDrafts, type HermaOfflineDraft } from "./hermaOfflineStore";
import { cancelHermaDraft, syncHermaDraft, syncHermaQueue } from "./hermaOfflineSync";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), getSession: vi.fn() }));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({ getSupabaseBrowserClient: () => ({ rpc: mocks.rpc, auth: { getSession: mocks.getSession } }) }));
const token = (sessionId: string) => `x.${btoa(JSON.stringify({ session_id: sessionId }))}.x`;
const draft = (): HermaOfflineDraft => ({ status: "pending", capture: { draftId: "draft", preparationId: "prep", userId: "operator", sessionId: "operator-session", capturedAt: "2026-12-10T00:00:00Z", barcode: "0000000000000", productId: "product", widthMm: 330, productVersion: 1, mappingVersion: 1, orderId: null, orderVersion: null, varianceReason: null, rows: [{ metres: 4000, count: 2, orderedCount: 0 }] } });
beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  mocks.rpc.mockReset(); mocks.getSession.mockReset();
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "manager" }, access_token: token("manager-session") } } });
});

it("keeps a different session for review without sending a stock operation", async () => {
  await addHermaDraft(draft());
  expect(await syncHermaDraft("draft")).toMatchObject({ status: "review", reviewReason: "PRINTLAB_OFFLINE_SESSION_REVIEW" });
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it("persists a manager adoption ID before sending and reuses it after a lost response", async () => {
  await addHermaDraft(draft());
  mocks.rpc.mockRejectedValueOnce(new Error("connection lost")).mockResolvedValueOnce({ data: { status: "synced", movementIds: [17] }, error: null });
  await expect(syncHermaDraft("draft", "reviewed")).rejects.toThrow();
  const saved = (await listHermaDrafts())[0];
  expect(saved).toMatchObject({ status: "pending", adoptionReason: "reviewed", adoptionUserId: "manager" });
  expect(saved?.adoptionId).toBeTruthy();
  expect(await syncHermaDraft("draft", "reviewed")).toMatchObject({ status: "synced", movementIds: [17] });
  expect(mocks.rpc.mock.calls[0]?.[1]).toMatchObject({ p_adoption_id: saved?.adoptionId });
  expect(mocks.rpc.mock.calls[1]?.[1]).toMatchObject({ p_adoption_id: saved?.adoptionId });
});

it("keeps a server-denied receipt for review", async () => {
  await addHermaDraft(draft());
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "operator" }, access_token: token("operator-session") } } });
  mocks.rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "PRINTLAB_OFFLINE_ORDER_CHANGED" } });
  expect(await syncHermaDraft("draft")).toMatchObject({ status: "review", reviewReason: "PRINTLAB_OFFLINE_ORDER_CHANGED" });
});

it("keeps an uncertain cancellation and records a confirmed cancellation", async () => {
  await addHermaDraft(draft());
  mocks.rpc.mockRejectedValueOnce(new Error("lost response")).mockResolvedValueOnce({ data: { status: "cancelled" }, error: null });
  await expect(cancelHermaDraft("draft", "conflict")).rejects.toThrow();
  expect((await listHermaDrafts())[0]?.status).toBe("pending");
  expect(await cancelHermaDraft("draft", "conflict")).toMatchObject({ status: "cancelled" });
  expect(await syncHermaDraft("draft")).toMatchObject({ status: "cancelled" });
  expect(mocks.rpc).toHaveBeenCalledTimes(2);
});

it("records an already completed receipt instead of cancelling it", async () => {
  await addHermaDraft(draft());
  mocks.rpc.mockResolvedValue({ data: { status: "synced", movementIds: [17] }, error: null });
  expect(await cancelHermaDraft("draft", "conflict")).toMatchObject({ status: "synced", movementIds: [17] });
});

it("synchronizes the original session only after a valid server result", async () => {
  await addHermaDraft(draft());
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "operator" }, access_token: token("operator-session") } } });
  mocks.rpc.mockResolvedValueOnce({ data: { status: "synced", movementIds: [] }, error: null })
    .mockResolvedValueOnce({ data: { status: "synced", movementIds: [17, 18] }, error: null });
  await expect(syncHermaDraft("draft")).rejects.toThrow("HERMA_SYNC_UNCONFIRMED");
  expect((await listHermaDrafts())[0]?.status).toBe("pending");
  expect(await syncHermaDraft("draft")).toMatchObject({ status: "synced", movementIds: [17, 18] });
  expect(mocks.rpc.mock.calls[0]?.[1]).toMatchObject({ p_adoption_id: null, p_capture: draft().capture });
});

it("requires a fresh explicit review before retrying an adoption in another session", async () => {
  await addHermaDraft(draft());
  mocks.rpc.mockRejectedValueOnce(new Error("connection lost"));
  await expect(syncHermaDraft("draft", "reviewed")).rejects.toThrow();
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "another-manager" }, access_token: token("other-session") } } });
  await expect(syncHermaDraft("draft")).rejects.toThrow("HERMA_ADOPTION_REVIEW_REQUIRED");
  expect(mocks.rpc).toHaveBeenCalledTimes(1);
  const firstId = (await listHermaDrafts())[0]?.adoptionId;
  mocks.rpc.mockResolvedValueOnce({ data: { status: "synced", movementIds: [17] }, error: null });
  expect(await syncHermaDraft("draft", "reviewed")).toMatchObject({ status: "synced", adoptionId: firstId, adoptionUserId: "another-manager" });
  expect(mocks.rpc.mock.calls[1]?.[1]).toMatchObject({ p_adoption_id: firstId });
});

it("automatically synchronizes only pending drafts owned by the current capture session", async () => {
  await addHermaDraft(draft());
  const other = draft(); other.capture.draftId = "other"; other.capture.userId = "other-user";
  await addHermaDraft(other);
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "operator" }, access_token: token("operator-session") } } });
  mocks.rpc.mockResolvedValue({ data: { status: "synced", movementIds: [17] }, error: null });
  await syncHermaQueue();
  expect(mocks.rpc).toHaveBeenCalledTimes(1);
  expect((await listHermaDrafts()).find(item => item.capture.draftId === "draft")?.status).toBe("synced");
  expect((await listHermaDrafts()).find(item => item.capture.draftId === "other")?.status).toBe("pending");
});

it("submits a new-width draft to the atomic creation endpoint", async () => {
  const item = draft(); item.capture.newProduct = { displayName: "TEST ONLY", supplierManufacturer: "TEST", supplierProductCode: "TEST-1", reportingGroup: "", storageLocation: "TEST", lowStockCount: 2, technicalNotes: "", materialFamily: "", appearance: "", thicknessMicrometres: null, grammageGPerM2: null, treatmentSpecification: "", coreDiameterMm: null, faceMaterialCode: "", adhesiveCode: "", linerCode: "" };
  await addHermaDraft(item);
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "operator" }, access_token: token("operator-session") } } });
  mocks.rpc.mockResolvedValue({ data: { status: "synced", movementIds: [17], productId: "12345678-1234-4234-8234-123456789abc" }, error: null });
  expect(await syncHermaDraft("draft")).toMatchObject({ status: "synced", createdProductId: "12345678-1234-4234-8234-123456789abc" });
  expect(mocks.rpc).toHaveBeenCalledWith("receive_herma_new_width", expect.objectContaining({ p_capture: item.capture }));
});
