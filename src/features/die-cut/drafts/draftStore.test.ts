import { beforeEach, describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { testRecord } from "../library/fakeDieProvider";
import {
  deleteDraft, draftExpiresAt, draftExpiresSoon, getDraft, listDrafts, purgeExpiredDrafts, saveDraft, type DieDraft,
} from "./draftStore";

beforeEach(() => { vi.stubGlobal("indexedDB", new IDBFactory()); });

function draft(id: string, userId: string): Omit<DieDraft, "createdAt" | "updatedAt"> {
  const record = testRecord();
  return { id, userId, dieId: record.id, dieName: record.name, winkNumber: record.winkNumber, baseVersion: 1, design: record.design,
    pressVersionId: "pv-1", finisherVersionId: "fv-1", pressPayload: record.pressPayload, finisherPayload: record.finisherPayload };
}
const day = (n: number) => new Date(Date.UTC(2026, 11, n, 12));

describe("personal die drafts (D-183)", () => {
  it("shows each author only their own drafts", async () => {
    await saveDraft(draft("d1", "alice"), day(1));
    await saveDraft(draft("d2", "alice"), day(2));
    await saveDraft(draft("d3", "bob"), day(2));
    expect((await listDrafts("alice", day(3))).map((item) => item.id)).toEqual(["d2", "d1"]);
    expect((await listDrafts("bob", day(3))).map((item) => item.id)).toEqual(["d3"]);
    expect(await getDraft("bob", "d1", day(3))).toBeNull();
    expect((await getDraft("alice", "d1", day(3)))?.design.name).toBe(testRecord().name);
  });

  it("keeps the creation time and refuses another user's draft id", async () => {
    await saveDraft(draft("d1", "alice"), day(1));
    const updated = await saveDraft(draft("d1", "alice"), day(5));
    expect(updated.createdAt).toBe(day(1).toISOString());
    expect(updated.updatedAt).toBe(day(5).toISOString());
    await expect(saveDraft(draft("d1", "bob"), day(6))).rejects.toThrow();
    expect((await getDraft("alice", "d1", day(6)))?.userId).toBe("alice");
  });

  it("only lets the author delete a draft", async () => {
    await saveDraft(draft("d1", "alice"), day(1));
    expect(await deleteDraft("bob", "d1")).toBe(false);
    expect(await deleteDraft("alice", "d1")).toBe(true);
    expect(await listDrafts("alice", day(2))).toEqual([]);
  });

  it("deletes drafts 30 days after the last edit and warns in the last 7", async () => {
    const saved = await saveDraft(draft("d1", "alice"), new Date("2026-11-01T12:00:00Z"));
    await saveDraft(draft("d2", "bob"), new Date("2026-11-20T12:00:00Z"));
    expect(draftExpiresAt(saved).toISOString()).toBe("2026-12-01T12:00:00.000Z");
    expect(draftExpiresSoon(saved, new Date("2026-11-24T11:59:00Z"))).toBe(false);
    expect(draftExpiresSoon(saved, new Date("2026-11-24T12:00:00Z"))).toBe(true);
    expect((await listDrafts("alice", new Date("2026-12-01T11:59:59Z"))).length).toBe(1);
    // Expiry also removes other users' expired drafts; it never reveals them.
    expect(await purgeExpiredDrafts(new Date("2026-12-20T12:00:00Z"))).toBe(2);
    expect(await listDrafts("bob", new Date("2026-12-20T12:00:00Z"))).toEqual([]);
  });
});
