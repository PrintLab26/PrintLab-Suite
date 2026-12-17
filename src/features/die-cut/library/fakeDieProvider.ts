import { cloneSeed, type FinisherProfile, type PressProfile } from "../../../domain/die-cut/engine";
import { DieOperationError, type ActiveProfile, type DieAccess, type DieHistoryEntry, type DieLibraryProvider, type DieRecord } from "../infrastructure/supabaseDieAdapter";
import { newDieDesign } from "./libraryModel";

// Test-only in-memory provider for the Die Library screens. TEST ONLY values.
export const PRESS_ID = "11111111-1111-4111-8111-111111111111";
export const FINISHER_ID = "22222222-2222-4222-8222-222222222222";

export function testProfiles(): ActiveProfile[] {
  const seed = cloneSeed();
  const press: PressProfile = { ...(seed.pressProfiles[0] as PressProfile), id: PRESS_ID, name: "TEST press" };
  const finisher: FinisherProfile = { ...(seed.finisherProfiles[0] as FinisherProfile), id: FINISHER_ID, name: "TEST finisher" };
  return [
    { profileId: PRESS_ID, kind: "press", versionId: "pv-1", versionNo: 1, payload: press, createdAt: "2026-12-17T08:00:00Z" },
    { profileId: FINISHER_ID, kind: "finisher", versionId: "fv-1", versionNo: 1, payload: finisher, createdAt: "2026-12-17T08:00:00Z" },
  ];
}

export function testRecord(overrides: Partial<DieRecord> = {}): DieRecord {
  const profiles = testProfiles();
  const press = profiles[0]?.payload as PressProfile;
  const finisher = profiles[1]?.payload as FinisherProfile;
  const id = overrides.id ?? "33333333-3333-4333-8333-333333333333";
  const design = newDieDesign({ id, name: overrides.name ?? "TEST die 48×196", press, finisher, shape: "roundedRectangle", widthMm: 48, lengthMm: 196, cornerRadiusMm: 2,
    labelsAcross: 6, labelsAround: 1, gapAcrossMm: 4, gapAroundMm: 0, now: "2026-12-17T08:00:00.000Z" });
  return { id, name: design.name, winkNumber: "WINK-TEST-1", design, usableQuantity: 2, lowStockThreshold: 1, archived: false, version: 1,
    pressVersionId: "pv-1", finisherVersionId: "fv-1", pressPayload: press, finisherPayload: finisher, newerProfileAvailable: false, updatedAt: "2026-12-17T08:00:00Z", ...overrides };
}

export class FakeDieProvider implements DieLibraryProvider {
  profiles = testProfiles();
  dies: DieRecord[] = [testRecord()];
  accessValue: DieAccess = { permissionCodes: ["dies.designs_edit", "dies.records_manage", "dies.settings_manage"], mfaVerified: true };
  calls: { name: string; input: unknown }[] = [];
  failNext: DieOperationError | null = null;

  /** Records the call and returns the queued failure, if any. */
  private record(name: string, input: unknown): DieOperationError | null {
    this.calls.push({ name, input });
    const failure = this.failNext;
    this.failNext = null;
    return failure;
  }

  access() { return Promise.resolve(this.accessValue); }
  listProfiles() { return Promise.resolve(structuredClone(this.profiles)); }
  listDies(includeArchived: boolean) { return Promise.resolve(structuredClone(this.dies.filter((die) => includeArchived || !die.archived))); }
  history(id: string): Promise<DieHistoryEntry[]> {
    return Promise.resolve([{ entryKind: "quantity", action: "opening", recordVersion: null, quantityBefore: 0, quantityAfter: 2, thresholdBefore: null, thresholdAfter: null,
      reason: null, actorName: `TEST actor ${id.slice(0, 4)}`, createdAt: "2026-12-17T08:00:00Z" }]);
  }
  publishProfile(input: Parameters<DieLibraryProvider["publishProfile"]>[0]) {
    const failure = this.record("publishProfile", input);
    if (failure) return Promise.reject(failure);
    return Promise.resolve("new-version");
  }
  createDie(input: Parameters<DieLibraryProvider["createDie"]>[0]) {
    const failure = this.record("createDie", input);
    if (failure) return Promise.reject(failure);
    return Promise.resolve(input.design.id);
  }
  saveDesign(input: Parameters<DieLibraryProvider["saveDesign"]>[0]) {
    const failure = this.record("saveDesign", input);
    if (failure) return Promise.reject(failure);
    return Promise.resolve(input.expectedVersion + 1);
  }
  setArchived(input: Parameters<DieLibraryProvider["setArchived"]>[0]) {
    const failure = this.record("setArchived", input);
    if (failure) return Promise.reject(failure);
    this.dies = this.dies.map((die) => die.id === input.id ? { ...die, archived: input.archived, version: die.version + 1 } : die);
    return Promise.resolve(input.expectedVersion + 1);
  }
  setThreshold(input: Parameters<DieLibraryProvider["setThreshold"]>[0]) {
    const failure = this.record("setThreshold", input);
    if (failure) return Promise.reject(failure);
    this.dies = this.dies.map((die) => die.id === input.id ? { ...die, lowStockThreshold: input.threshold, version: die.version + 1 } : die);
    return Promise.resolve(input.expectedVersion + 1);
  }
}
