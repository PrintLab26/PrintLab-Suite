import { cloneSeed, type FinisherProfile, type PressProfile } from "../../../domain/die-cut/engine";
import { DieOperationError, type ActiveProfile, type DieAccess, type DieAlert, type DieAttachment, type DieHistoryEntry, type DieOrder, type DieLibraryProvider, type DieRecord, type PresetPlate } from "../infrastructure/supabaseDieAdapter";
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

export const PRESET_ID = "44444444-4444-4444-8444-444444444444";
export const PRESET_2_ID = "55555555-5555-4555-8555-555555555555";

export function testAlert(overrides: Partial<DieAlert> = {}): DieAlert {
  return { id: "66666666-6666-4666-8666-666666666666", dieTypeId: testRecord().id, dieName: "TEST die 48×196", winkNumber: "WINK-TEST-1", state: "needs_ordering",
    usableQuantity: 1, lowStockThreshold: 1, flaggedQuantity: 1, flaggedAt: "2026-12-17T09:00:00Z", acknowledgedByName: null, acknowledgedAt: null,
    closedByName: null, closedAt: null, closeReason: null, version: 1, ...overrides };
}

export const ORDER_ID = "99999999-9999-4999-8999-999999999999";

export function testOrder(overrides: Partial<DieOrder> = {}): DieOrder {
  return { id: ORDER_ID, alertId: testAlert().id, dieTypeId: testRecord().id, dieName: "TEST die 48×196", winkNumber: "WINK-TEST-1", orderedQuantity: 3,
    receivedQuantity: 0, outstandingQuantity: 3, expectedDate: "2026-12-24", overdue: false, reference: "TEST-PO-1", status: "open", closeReason: null,
    createdByName: "TEST purchaser", createdAt: "2026-12-17T09:30:00Z", updatedAt: "2026-12-17T09:30:00Z", version: 1, ...overrides };
}

export function testAttachment(overrides: Partial<DieAttachment> = {}): DieAttachment {
  return { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", dieTypeId: testRecord().id, logicalName: "Supplier dieline", versionNo: 1, latest: true,
    fileName: "dieline.pdf", mimeType: "application/pdf", sizeBytes: 245_760, sha256: "a".repeat(64), storagePath: `${testRecord().id}/op.pdf`,
    uploadedByName: "TEST designer", uploadedAt: "2026-12-17T10:00:00Z", archived: false, archivedAt: null, version: 1, ...overrides };
}

export class FakeDieProvider implements DieLibraryProvider {
  presets: PresetPlate[] = [
    { presetId: PRESET_ID, presetLabel: "TEST preset 50×30", presetActive: true, dieTypeId: null, dieName: null, winkNumber: null, usableQuantity: null, assignedAt: null },
    { presetId: PRESET_2_ID, presetLabel: "TEST preset 40×40", presetActive: true, dieTypeId: null, dieName: null, winkNumber: null, usableQuantity: null, assignedAt: null },
  ];
  alerts: DieAlert[] = [];
  orders: DieOrder[] = [];
  attachments: DieAttachment[] = [];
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

  userId: string | null = "test-user-1";
  access() { return Promise.resolve(this.accessValue); }
  sessionUserId() { return Promise.resolve(this.userId); }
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
  listAlerts(includeClosed: boolean) { return Promise.resolve(structuredClone(this.alerts.filter((alert) => includeClosed || ["needs_ordering", "ordered", "no_longer_needed"].includes(alert.state)))); }
  listPresetPlates() { return Promise.resolve(structuredClone(this.presets)); }
  private bump(id: string, change: Partial<DieRecord> = {}) {
    this.dies = this.dies.map((die) => die.id === id ? { ...die, ...change, version: die.version + 1 } : die);
    return this.dies.find((die) => die.id === id)?.version ?? 0;
  }
  private setPlate(presetId: string, die: DieRecord | null) {
    this.presets = this.presets.map((preset) => preset.presetId === presetId
      ? { ...preset, dieTypeId: die?.id ?? null, dieName: die?.name ?? null, winkNumber: die?.winkNumber ?? null, usableQuantity: die?.usableQuantity ?? null, assignedAt: die ? "2026-12-17T10:00:00Z" : null }
      : preset);
  }
  assignPlate(input: Parameters<DieLibraryProvider["assignPlate"]>[0]) {
    const failure = this.record("assignPlate", input);
    if (failure) return Promise.reject(failure);
    const die = this.dies.find((item) => item.id === input.dieId) ?? null;
    this.setPlate(input.presetId, die);
    return Promise.resolve(this.bump(input.dieId));
  }
  removePlate(input: Parameters<DieLibraryProvider["removePlate"]>[0]) {
    const failure = this.record("removePlate", input);
    if (failure) return Promise.reject(failure);
    const preset = this.presets.find((item) => item.dieTypeId === input.dieId);
    if (preset) this.setPlate(preset.presetId, null);
    return Promise.resolve(this.bump(input.dieId));
  }
  replaceDamagedPlate(input: Parameters<DieLibraryProvider["replaceDamagedPlate"]>[0]) {
    const failure = this.record("replaceDamagedPlate", input);
    if (failure) return Promise.reject(failure);
    const die = this.dies.find((item) => item.id === input.dieId);
    const preset = this.presets.find((item) => item.dieTypeId === input.dieId);
    const version = this.bump(input.dieId, { usableQuantity: (die?.usableQuantity ?? 1) - 1 });
    if (preset && input.outcome !== "same") this.setPlate(preset.presetId, input.outcome === "switch" ? this.dies.find((item) => item.id === input.switchDieId) ?? null : null);
    return Promise.resolve(version);
  }
  correctQuantity(input: Parameters<DieLibraryProvider["correctQuantity"]>[0]) {
    const failure = this.record("correctQuantity", input);
    if (failure) return Promise.reject(failure);
    return Promise.resolve(this.bump(input.dieId, { usableQuantity: input.newQuantity }));
  }
  acknowledgeAlert(input: Parameters<DieLibraryProvider["acknowledgeAlert"]>[0]) {
    const failure = this.record("acknowledgeAlert", input);
    if (failure) return Promise.reject(failure);
    this.alerts = this.alerts.map((alert) => alert.id === input.alertId ? { ...alert, acknowledgedByName: "TEST viewer", acknowledgedAt: "2026-12-17T10:00:00Z", version: alert.version + 1 } : alert);
    return Promise.resolve(input.expectedVersion + 1);
  }
  closeAlert(input: Parameters<DieLibraryProvider["closeAlert"]>[0]) {
    const failure = this.record("closeAlert", input);
    if (failure) return Promise.reject(failure);
    this.alerts = this.alerts.map((alert) => alert.id === input.alertId ? { ...alert, state: "closed", closeReason: input.reason, version: alert.version + 1 } : alert);
    return Promise.resolve(input.expectedVersion + 1);
  }
  listOrders(includeClosed: boolean) { return Promise.resolve(structuredClone(this.orders.filter((order) => includeClosed || order.status === "open"))); }
  private setAlert(alertId: string, change: Partial<DieAlert>) {
    this.alerts = this.alerts.map((alert) => alert.id === alertId ? { ...alert, ...change, version: alert.version + 1 } : alert);
  }
  private changeOrder(orderId: string, change: Partial<DieOrder>) {
    const order = this.orders.find((item) => item.id === orderId);
    if (!order) return 0;
    const next = { ...order, ...change, version: order.version + 1 };
    next.outstandingQuantity = next.orderedQuantity - next.receivedQuantity;
    this.orders = this.orders.map((item) => item.id === orderId ? next : item);
    return next.version;
  }
  recordOrder(input: Parameters<DieLibraryProvider["recordOrder"]>[0]) {
    const failure = this.record("recordOrder", input);
    if (failure) return Promise.reject(failure);
    const alert = this.alerts.find((item) => item.id === input.alertId);
    const id = `order-${String(this.orders.length + 1)}`;
    this.orders = [...this.orders, testOrder({ id, alertId: input.alertId, dieTypeId: alert?.dieTypeId ?? "", dieName: alert?.dieName ?? "", winkNumber: alert?.winkNumber ?? "",
      orderedQuantity: input.quantity, outstandingQuantity: input.quantity, expectedDate: input.expectedDate, reference: input.reference })];
    this.setAlert(input.alertId, { state: "ordered" });
    return Promise.resolve(id);
  }
  editOrder(input: Parameters<DieLibraryProvider["editOrder"]>[0]) {
    const failure = this.record("editOrder", input);
    if (failure) return Promise.reject(failure);
    return Promise.resolve(this.changeOrder(input.orderId, { orderedQuantity: input.quantity, expectedDate: input.expectedDate, reference: input.reference }));
  }
  private stop(name: "cancelOrder" | "closeOrderRemainder", input: { orderId: string; expectedVersion: number; reason: string }) {
    const failure = this.record(name, input);
    if (failure) return Promise.reject(failure);
    const order = this.orders.find((item) => item.id === input.orderId);
    const version = this.changeOrder(input.orderId, { status: name === "cancelOrder" ? "cancelled" : "remainder_closed", closeReason: input.reason });
    if (order) this.setAlert(order.alertId, { state: "needs_ordering", acknowledgedAt: null, acknowledgedByName: null });
    return Promise.resolve(version);
  }
  cancelOrder(input: Parameters<DieLibraryProvider["cancelOrder"]>[0]) { return this.stop("cancelOrder", input); }
  closeOrderRemainder(input: Parameters<DieLibraryProvider["closeOrderRemainder"]>[0]) { return this.stop("closeOrderRemainder", input); }
  confirmReceipt(input: Parameters<DieLibraryProvider["confirmReceipt"]>[0]) {
    const failure = this.record("confirmReceipt", input);
    if (failure) return Promise.reject(failure);
    const order = this.orders.find((item) => item.id === input.orderId);
    if (!order) return Promise.resolve(0);
    const received = order.receivedQuantity + input.quantity;
    const version = this.changeOrder(order.id, { receivedQuantity: received, status: received === order.orderedQuantity ? "received" : "open" });
    const die = this.dies.find((item) => item.id === order.dieTypeId);
    if (die) {
      this.bump(die.id, { usableQuantity: die.usableQuantity + input.quantity });
      const need = die.usableQuantity + input.quantity <= die.lowStockThreshold;
      if (received === order.orderedQuantity) this.setAlert(order.alertId, need ? { state: "needs_ordering", acknowledgedAt: null, acknowledgedByName: null } : { state: "resolved" });
      else if (!need) this.setAlert(order.alertId, { state: "no_longer_needed" });
    }
    return Promise.resolve(version);
  }
  listAttachments(dieId: string, includeArchived: boolean) {
    return Promise.resolve(structuredClone(this.attachments.filter((item) => item.dieTypeId === dieId && (includeArchived || !item.archived))));
  }
  uploadAttachment(input: Parameters<DieLibraryProvider["uploadAttachment"]>[0]) {
    const failure = this.record("uploadAttachment", { ...input, file: input.file.name });
    if (failure) return Promise.reject(failure);
    const key = input.logicalName.trim().toLowerCase();
    const same = this.attachments.filter((item) => item.dieTypeId === input.dieId && item.logicalName.toLowerCase() === key);
    const versionNo = same.length + 1;
    const id = `file-${String(this.attachments.length + 1)}`;
    this.attachments = [...this.attachments.map((item) => same.includes(item) ? { ...item, latest: false } : item),
      testAttachment({ id, dieTypeId: input.dieId, logicalName: input.logicalName.trim(), versionNo, fileName: input.file.name, mimeType: input.file.type,
        sizeBytes: input.file.size, storagePath: `${input.dieId}/${input.operationId}`, uploadedAt: "2026-12-17T11:00:00Z" })];
    return Promise.resolve(id);
  }
  setAttachmentArchived(input: Parameters<DieLibraryProvider["setAttachmentArchived"]>[0]) {
    const failure = this.record("setAttachmentArchived", input);
    if (failure) return Promise.reject(failure);
    this.attachments = this.attachments.map((item) => item.id === input.attachmentId
      ? { ...item, archived: input.archived, archivedAt: input.archived ? "2026-12-17T12:00:00Z" : null, version: item.version + 1 } : item);
    return Promise.resolve(input.expectedVersion + 1);
  }
  attachmentLink(attachment: DieAttachment) {
    this.calls.push({ name: "attachmentLink", input: attachment.id });
    return Promise.resolve(`https://storage.test/signed/${attachment.id}`);
  }
}
