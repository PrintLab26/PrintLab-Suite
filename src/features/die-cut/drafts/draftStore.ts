import type { DieSpecification, FinisherProfile, PressProfile } from "../../../domain/die-cut/engine";

// Personal offline die design drafts (D-183, D-201, architecture §7). Kept in
// this browser's IndexedDB only, bound to their author's user id and never
// synced automatically. Browser storage is not encrypted: anyone with access to
// the device can read it (D-145), so drafts hold design values only — never
// credentials, stock, assignments, orders or receipts.

export const DIE_DRAFT_DATABASE = "printlab.die-drafts";
export const DIE_DRAFT_LIFETIME_DAYS = 30;
export const DIE_DRAFT_WARNING_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface DieDraft {
  id: string;
  userId: string;
  dieId: string;
  dieName: string;
  winkNumber: string;
  /** Shared record version the draft started from; a newer one stops submit for review. */
  baseVersion: number;
  design: DieSpecification;
  pressVersionId: string;
  finisherVersionId: string;
  pressPayload: PressProfile;
  finisherPayload: FinisherProfile;
  createdAt: string;
  updatedAt: string;
}

export function draftExpiresAt(draft: Pick<DieDraft, "updatedAt">): Date {
  return new Date(Date.parse(draft.updatedAt) + DIE_DRAFT_LIFETIME_DAYS * DAY_MS);
}

export function draftExpired(draft: Pick<DieDraft, "updatedAt">, now: Date): boolean {
  return draftExpiresAt(draft).getTime() <= now.getTime();
}

export function draftExpiresSoon(draft: Pick<DieDraft, "updatedAt">, now: Date): boolean {
  return draftExpiresAt(draft).getTime() - now.getTime() <= DIE_DRAFT_WARNING_DAYS * DAY_MS;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DIE_DRAFT_DATABASE, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("drafts", { keyPath: "id" });
      store.createIndex("userId", "userId");
    };
    request.onerror = () => { reject(request.error ?? new Error("Die draft database unavailable")); };
    request.onsuccess = () => { resolve(request.result); };
  });
}

async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore, finish: (value: T) => void) => void): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("drafts", mode);
    let result: T | undefined;
    let done = false;
    action(tx.objectStore("drafts"), (value) => { result = value; done = true; });
    tx.oncomplete = () => { db.close(); if (done) resolve(result as T); else reject(new Error("Die draft transaction incomplete")); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error("Die draft transaction aborted")); };
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error("Die draft transaction failed")); };
  });
}

/** Deletes every draft on this device whose last edit is 30 or more days old, whoever wrote it. */
export function purgeExpiredDrafts(now = new Date()): Promise<number> {
  return transact<number>("readwrite", (store, finish) => {
    let removed = 0;
    const cursor = store.openCursor();
    cursor.onsuccess = () => {
      const current = cursor.result;
      if (!current) { finish(removed); return; }
      if (draftExpired(current.value as DieDraft, now)) { current.delete(); removed += 1; }
      current.continue();
    };
  });
}

/** The signed-in author's drafts, most recently edited first. Expired drafts are purged first. */
export async function listDrafts(userId: string, now = new Date()): Promise<DieDraft[]> {
  await purgeExpiredDrafts(now);
  const drafts = await transact<DieDraft[]>("readonly", (store, finish) => {
    const request = store.index("userId").getAll(userId) as IDBRequest<DieDraft[]>;
    request.onsuccess = () => { finish(request.result); };
  });
  return drafts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** One draft, only for its author and only while it has not expired. */
export async function getDraft(userId: string, id: string, now = new Date()): Promise<DieDraft | null> {
  await purgeExpiredDrafts(now);
  const draft = await transact<DieDraft | undefined>("readonly", (store, finish) => {
    const request = store.get(id) as IDBRequest<DieDraft | undefined>;
    request.onsuccess = () => { finish(request.result); };
  });
  return draft?.userId === userId ? draft : null;
}

/** Creates or replaces the author's draft and stamps the edit time. Another user's draft id is refused. */
export async function saveDraft(draft: Omit<DieDraft, "updatedAt" | "createdAt"> & { createdAt?: string }, now = new Date()): Promise<DieDraft> {
  const stamp = now.toISOString();
  return transact<DieDraft>("readwrite", (store, finish) => {
    const request = store.get(draft.id) as IDBRequest<DieDraft | undefined>;
    request.onsuccess = () => {
      const existing = request.result;
      if (existing && existing.userId !== draft.userId) { store.transaction.abort(); return; }
      const saved: DieDraft = { ...draft, createdAt: existing?.createdAt ?? draft.createdAt ?? stamp, updatedAt: stamp };
      store.put(saved);
      finish(saved);
    };
  });
}

/** Deletes the author's own draft; returns false when it is not theirs or not there. */
export function deleteDraft(userId: string, id: string): Promise<boolean> {
  return transact<boolean>("readwrite", (store, finish) => {
    const request = store.get(id) as IDBRequest<DieDraft | undefined>;
    request.onsuccess = () => {
      if (request.result?.userId !== userId) { finish(false); return; }
      store.delete(id);
      finish(true);
    };
  });
}
