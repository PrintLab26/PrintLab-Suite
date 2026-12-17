import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../../shared/i18n/I18nProvider";
import { DieOperationError } from "../infrastructure/supabaseDieAdapter";
import DieRecordDesignerPage from "../library/DieRecordDesignerPage";
import { FakeDieProvider, testRecord } from "../library/fakeDieProvider";
import DieDraftsPage from "./DieDraftsPage";
import { listDrafts, saveDraft, type DieDraft } from "./draftStore";

beforeEach(() => { vi.stubGlobal("indexedDB", new IDBFactory()); });

function renderAt(path: string, provider: FakeDieProvider, now?: Date) {
  return render(<I18nProvider><MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/dies/designer/:id" element={<DieRecordDesignerPage provider={provider} />} />
    <Route path="/dies/drafts" element={<DieDraftsPage provider={provider} now={now} />} />
  </Routes></MemoryRouter></I18nProvider>);
}

async function storedDraft(overrides: Partial<DieDraft> = {}, at = new Date()) {
  const record = testRecord();
  return saveDraft({ id: "draft-1", userId: "test-user-1", dieId: record.id, dieName: record.name, winkNumber: record.winkNumber, baseVersion: 1,
    design: { ...record.design, name: "TEST draft name" }, pressVersionId: "pv-1", finisherVersionId: "fv-1", pressPayload: record.pressPayload,
    finisherPayload: record.finisherPayload, ...overrides }, at);
}

describe("personal die drafts (slice 6, D-183, D-201)", () => {
  it("saves the record design as a personal draft without calling the server", async () => {
    const provider = new FakeDieProvider();
    renderAt(`/dies/designer/${testRecord().id}`, provider);
    fireEvent.click(await screen.findByRole("button", { name: "Save personal draft" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Saved as a personal draft on this device.");
    const drafts = await listDrafts("test-user-1");
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ dieId: testRecord().id, baseVersion: 1, pressVersionId: "pv-1", finisherVersionId: "fv-1", dieName: testRecord().name });
    expect(provider.calls).toEqual([]);
    // A second save updates the same draft.
    fireEvent.click(screen.getByRole("button", { name: "Save personal draft" }));
    await waitFor(async () => { expect((await listDrafts("test-user-1"))[0]?.id).toBe(drafts[0]?.id); });
    expect(await listDrafts("test-user-1")).toHaveLength(1);
  });

  it("needs a signed-in author", async () => {
    const provider = new FakeDieProvider();
    provider.userId = null;
    renderAt(`/dies/designer/${testRecord().id}`, provider);
    fireEvent.click(await screen.findByRole("button", { name: "Save personal draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sign in to see your personal drafts.");
  });

  it("lists only the author's drafts with the unencrypted-storage notice and expiry", async () => {
    await storedDraft({}, new Date("2026-12-01T12:00:00Z"));
    await storedDraft({ id: "draft-2", userId: "someone-else" }, new Date("2026-12-01T12:00:00Z"));
    renderAt("/dies/drafts", new FakeDieProvider(), new Date("2026-12-26T12:00:00Z"));
    expect(screen.getByRole("note")).toHaveTextContent("not encrypted, so anyone with access to this PC can read them");
    expect(await screen.findByRole("heading", { name: testRecord().name })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Open" })).toHaveLength(1);
    expect(screen.getByText(/Deleted soon/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute("href", `/dies/designer/${testRecord().id}?draft=draft-1`);
  });

  it("shows nothing while signed out", async () => {
    await storedDraft();
    const provider = new FakeDieProvider();
    provider.userId = null;
    renderAt("/dies/drafts", provider);
    expect(await screen.findByRole("alert")).toHaveTextContent("Sign in to see your personal drafts.");
    expect(screen.queryByRole("link", { name: "Open" })).not.toBeInTheDocument();
  });

  it("deletes a draft only after confirmation", async () => {
    await storedDraft();
    renderAt("/dies/drafts", new FakeDieProvider());
    fireEvent.click(await screen.findByRole("button", { name: "Delete draft" }));
    expect(screen.getByText("Delete this draft from this device? It cannot be recovered.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await listDrafts("test-user-1")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Delete draft" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Delete draft" }).at(-1) as HTMLElement);
    expect(await screen.findByText("You have no personal drafts on this device.")).toBeInTheDocument();
  });

  it("opens a draft offline and submits it against its base version", async () => {
    await storedDraft();
    const provider = new FakeDieProvider();
    provider.dies = []; // The shared record is not needed to open the draft.
    renderAt(`/dies/designer/${testRecord().id}?draft=draft-1`, provider);
    expect(await screen.findByText(/You are editing your personal draft/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Saved ✓" }));
    await waitFor(() => { expect(provider.calls).toHaveLength(1); });
    expect(provider.calls[0]).toMatchObject({ name: "saveDesign", input: { id: testRecord().id, expectedVersion: 1, pressVersionId: "pv-1", finisherVersionId: "fv-1", design: { name: "TEST draft name" } } });
    expect(await screen.findByRole("status")).toHaveTextContent("Draft submitted to the shared library and removed from this device.");
    expect(await listDrafts("test-user-1")).toEqual([]);
  });

  it("refuses another user's draft", async () => {
    await storedDraft({ userId: "someone-else" });
    renderAt(`/dies/designer/${testRecord().id}?draft=draft-1`, new FakeDieProvider());
    expect(await screen.findByRole("alert")).toHaveTextContent("This draft is not available");
  });

  it("stops a stale submit for a side-by-side review before submitting over the newer version", async () => {
    await storedDraft();
    const provider = new FakeDieProvider();
    provider.dies = [testRecord({ version: 5, name: "TEST renamed by someone" })];
    provider.failNext = new DieOperationError("STALE");
    renderAt(`/dies/designer/${testRecord().id}?draft=draft-1`, provider);
    fireEvent.click(await screen.findByRole("button", { name: "Saved ✓" }));
    expect(await screen.findByRole("heading", { name: "Review before submitting" })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /Name TEST renamed by someone TEST draft name/ })).toHaveClass("dl-differs");
    expect(screen.getByRole("columnheader", { name: /Shared record \(Based on version 5\)/ })).toBeInTheDocument();
    expect(await listDrafts("test-user-1")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Submit my draft over the current version" }));
    await waitFor(() => { expect(provider.calls).toHaveLength(2); });
    expect(provider.calls[1]).toMatchObject({ name: "saveDesign", input: { expectedVersion: 5 } });
    expect(await screen.findByText("Draft submitted to the shared library and removed from this device.")).toBeInTheDocument();
    expect(await listDrafts("test-user-1")).toEqual([]);
  });

  it("keeps the draft when the review is dismissed", async () => {
    await storedDraft();
    const provider = new FakeDieProvider();
    provider.dies = [testRecord({ version: 5 })];
    provider.failNext = new DieOperationError("STALE");
    renderAt(`/dies/designer/${testRecord().id}?draft=draft-1`, provider);
    fireEvent.click(await screen.findByRole("button", { name: "Saved ✓" }));
    fireEvent.click(await screen.findByRole("button", { name: "Keep editing the draft" }));
    expect(screen.queryByRole("heading", { name: "Review before submitting" })).not.toBeInTheDocument();
    expect(await listDrafts("test-user-1")).toHaveLength(1);
  });
});
