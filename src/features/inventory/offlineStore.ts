// D-145: this database contains no credentials and is readable within the browser profile.
export type OfflineGroup = { id: string; productId: string; length: number | null; count: number; version: number };
export type OfflineProduct = { id: string; name: string; kind: "substrate" | "coating_adhesive"; location: string; weight: number | null; width: number | null; version: number };
export type OfflineOrder = { id: string; productId: string; remaining: number; orderedCount: number; length: number | null; reference: string };
export type OfflineQr = { productId: string; receiveId: string; pickId: string };
export type OfflineSnapshot = { userId: string; sessionId: string; username: string; deviceId: string; capturedAt: string; products: OfflineProduct[]; groups: OfflineGroup[]; orders: OfflineOrder[]; qr: OfflineQr[] };
export type OfflineMovement = { operationId: string; userId: string; sessionId: string; deviceId: string; capturedAt: string; action: "receive" | "pick"; productId: string; productName: string; productKind: OfflineProduct["kind"]; productVersion: number; groupId: string | null; groupVersion: number | null; lastKnownCount: number | null; count: number; length: number | null; weight: number | null; orderId: string | null; orderRemaining: number | null; orderLength: number | null; qrId: string | null; status: "pending"; syncStatus?: "synced" | "review" | "cancelled"; syncReason?: string };

const databaseName = "printlab-offline-v1";
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore("snapshot"); request.result.createObjectStore("queue", { keyPath: "operationId" }); };
    request.onerror = () => { reject(request.error ?? new Error("Offline database unavailable")); };
    request.onsuccess = () => { resolve(request.result); };
  });
}
async function run<T>(store: string, mode: IDBTransactionMode, action: (objectStore: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode); const request = action(transaction.objectStore(store));
    transaction.oncomplete = () => { db.close(); resolve(request.result); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("Offline transaction aborted")); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("Offline transaction failed")); };
  });
}
export const loadOfflineSnapshot = () => run<OfflineSnapshot | undefined>("snapshot", "readonly", store => store.get("current") as IDBRequest<OfflineSnapshot | undefined>);
export const saveOfflineSnapshot = (snapshot: OfflineSnapshot) => run<IDBValidKey>("snapshot", "readwrite", store => store.put(snapshot, "current"));
export const listOfflineMovements = () => run<OfflineMovement[]>("queue", "readonly", store => store.getAll() as IDBRequest<OfflineMovement[]>);
export const addOfflineMovement = (movement: OfflineMovement) => run<IDBValidKey>("queue", "readwrite", store => store.add(movement));
export const updateOfflineMovement = (movement: OfflineMovement) => run<IDBValidKey>("queue", "readwrite", store => store.put(movement));
export function offlineCapture(movement: OfflineMovement) {
  const capture = { ...movement };
  delete capture.syncStatus; delete capture.syncReason;
  return capture;
}
