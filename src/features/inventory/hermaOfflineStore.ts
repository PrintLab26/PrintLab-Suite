import type { HermaMapping } from "./hermaReceipt";

export type HermaNewProduct = {
  displayName: string; supplierManufacturer: string; supplierProductCode: string; reportingGroup: string;
  storageLocation: string; lowStockCount: number; technicalNotes: string; materialFamily: string; appearance: string;
  thicknessMicrometres: number | null; grammageGPerM2: number | null; treatmentSpecification: string;
  coreDiameterMm: number | null; faceMaterialCode: string; adhesiveCode: string; linerCode: string;
};
// Dedicated database: the existing Receive/Pick queue is not upgraded or deleted.
// This browser-local data is unencrypted and must never contain credentials.
export type HermaOfflineSnapshot = {
  userId: string; sessionId: string; preparationId: string; preparedAt: string;
  mappings: HermaMapping[];
  products?: { id: string; name: string; widthMm: number; version: number; template?: HermaNewProduct }[];
  orders?: { id: string; productId: string; remaining: number; length: number; version: number; reference: string }[];
};
export type HermaBatchCapture = {
  draftId: string; preparationId: string; userId: string; sessionId: string; capturedAt: string;
  barcode: string; productId: string; widthMm: number; productVersion: number; mappingVersion: number;
  orderId: string | null; orderVersion: number | null; varianceReason: string | null;
  rows: { metres: number; count: number; orderedCount: number }[];
  newProduct?: HermaNewProduct;
};
export type HermaOfflineDraft = {
  capture: HermaBatchCapture;
  status: "pending" | "review" | "synced" | "cancelled";
  adoptionId?: string; adoptionReason?: string; movementIds?: number[]; reviewReason?: string;
  adoptionUserId?: string; adoptionSessionId?: string;
  createdProductId?: string;
};
const database = "printlab-herma-offline-v1";
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("snapshots");
      request.result.createObjectStore("drafts", { keyPath: "capture.draftId" });
    };
    request.onerror = () => { reject(request.error ?? new Error("HERMA database unavailable")); };
    request.onsuccess = () => { resolve(request.result); };
  });
}
async function run<T>(name: string, mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode); const request = action(tx.objectStore(name));
    tx.oncomplete = () => { db.close(); resolve(request.result); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error("HERMA transaction aborted")); };
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error("HERMA transaction failed")); };
  });
}
const snapshotKey = (userId: string, sessionId: string) => `${userId}:${sessionId}`;
export const saveHermaSnapshot = (snapshot: HermaOfflineSnapshot) =>
  run<IDBValidKey>("snapshots", "readwrite", store => store.put(snapshot, snapshotKey(snapshot.userId, snapshot.sessionId)));
export const loadHermaSnapshot = (userId: string, sessionId: string) =>
  run<HermaOfflineSnapshot | undefined>("snapshots", "readonly", store => store.get(snapshotKey(userId, sessionId)) as IDBRequest<HermaOfflineSnapshot | undefined>);
export const addHermaDraft = (draft: HermaOfflineDraft) =>
  run<IDBValidKey>("drafts", "readwrite", store => store.add(draft));
export const listHermaDrafts = () => run<HermaOfflineDraft[]>("drafts", "readonly", store => store.getAll() as IDBRequest<HermaOfflineDraft[]>);

/** Local state is advisory; the server remains the authority for stock and permission. */
export async function updateHermaDraft(
  draftId: string,
  change: { status?: HermaOfflineDraft["status"]; adoptionId?: string; adoptionReason?: string; adoptionUserId?: string; adoptionSessionId?: string; movementIds?: number[]; reviewReason?: string; createdProductId?: string },
): Promise<HermaOfflineDraft> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("drafts", "readwrite");
    const store = tx.objectStore("drafts");
    const request = store.get(draftId) as IDBRequest<HermaOfflineDraft | undefined>;
    let updated: HermaOfflineDraft | undefined;
    let failure: Error | undefined;
    request.onsuccess = () => {
      const current = request.result;
      if (!current) { failure = new Error("HERMA draft missing"); tx.abort(); return; }
      if (current.status === "synced" || current.status === "cancelled") { updated = current; return; }
      if (current.adoptionId && change.adoptionId && current.adoptionId !== change.adoptionId) {
        failure = new Error("HERMA adoption already staged"); tx.abort(); return;
      }
      updated = { ...current, ...change, capture: current.capture };
      store.put(updated);
    };
    tx.oncomplete = () => { db.close(); if (updated) resolve(updated); else reject(new Error("HERMA update failed")); };
    tx.onabort = () => { db.close(); reject(failure ?? tx.error ?? new Error("HERMA update aborted")); };
    tx.onerror = () => { db.close(); reject(failure ?? tx.error ?? new Error("HERMA update failed")); };
  });
}
