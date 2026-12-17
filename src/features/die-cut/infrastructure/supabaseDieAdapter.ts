import { getSupabaseBrowserClient, type SupabaseBrowserClient } from "../../../shared/api/supabaseBrowserClient";
import type { DieSpecification, FinisherProfile, PressProfile } from "../../../domain/die-cut/engine";

// Slice 3 server adapter for the Die Library (architecture §5). Every call goes
// through the security-definer RPCs in 20261217090000_die_library_foundation.sql.

export type DieErrorCode = "PERMISSION_DENIED" | "STALE" | "DUPLICATE" | "ASSIGNED" | "NO_SPARE" | "ORDER_OPEN" | "BELOW_RECEIVED" | "EXCEEDS_OUTSTANDING" | "FILE_TOO_LARGE" | "FILE_TYPE" | "INVALID" | "CONFLICT" | "FAILED";

export class DieOperationError extends Error {
  constructor(readonly code: DieErrorCode) { super(code); }
}

export interface ActiveProfile {
  profileId: string;
  kind: "press" | "finisher";
  versionId: string;
  versionNo: number;
  payload: PressProfile | FinisherProfile;
  createdAt: string;
}

export interface DieRecord {
  id: string;
  name: string;
  winkNumber: string;
  design: DieSpecification;
  usableQuantity: number;
  lowStockThreshold: number;
  archived: boolean;
  version: number;
  pressVersionId: string;
  finisherVersionId: string;
  pressPayload: PressProfile;
  finisherPayload: FinisherProfile;
  newerProfileAvailable: boolean;
  updatedAt: string;
}

export type DieAlertState = "needs_ordering" | "ordered" | "no_longer_needed" | "resolved" | "closed";

export interface DieAlert {
  id: string; dieTypeId: string; dieName: string; winkNumber: string; state: DieAlertState; usableQuantity: number; lowStockThreshold: number;
  flaggedQuantity: number; flaggedAt: string; acknowledgedByName: string | null; acknowledgedAt: string | null; closedByName: string | null;
  closedAt: string | null; closeReason: string | null; version: number;
}

/** One row per label preset; die fields are null when the preset has no active plate. */
export interface PresetPlate {
  presetId: string; presetLabel: string; presetActive: boolean; dieTypeId: string | null; dieName: string | null; winkNumber: string | null;
  usableQuantity: number | null; assignedAt: string | null;
}

export type DamagedOutcome = "same" | "none" | "switch";

/** One stored version of a die file (D-184); archived versions stay downloadable. */
export interface DieAttachment {
  id: string; dieTypeId: string; logicalName: string; versionNo: number; latest: boolean; fileName: string; mimeType: string; sizeBytes: number;
  sha256: string; storagePath: string; uploadedByName: string; uploadedAt: string; archived: boolean; archivedAt: string | null; version: number;
}

export type DieOrderStatus = "open" | "received" | "cancelled" | "remainder_closed";

/** A supplier order recorded after ordering externally (D-180, D-196); overdue is derived by the server. */
export interface DieOrder {
  id: string; alertId: string; dieTypeId: string; dieName: string; winkNumber: string; orderedQuantity: number; receivedQuantity: number;
  outstandingQuantity: number; expectedDate: string; overdue: boolean; reference: string | null; status: DieOrderStatus; closeReason: string | null;
  createdByName: string; createdAt: string; updatedAt: string; version: number;
}

export interface DieHistoryEntry {
  entryKind: "record" | "quantity" | "plate" | "alert" | "order" | "file";
  action: string;
  recordVersion: number | null;
  quantityBefore: number | null;
  quantityAfter: number | null;
  thresholdBefore: number | null;
  thresholdAfter: number | null;
  reason: string | null;
  actorName: string;
  createdAt: string;
}

export interface DieAccess { permissionCodes: string[]; mfaVerified: boolean }

export interface DieLibraryProvider {
  access(): Promise<DieAccess>;
  /** The signed-in user's id from the locally stored session (works offline); null when signed out. */
  sessionUserId(): Promise<string | null>;
  listProfiles(): Promise<ActiveProfile[]>;
  publishProfile(input: { profileId: string; kind: "press" | "finisher"; expectedVersionNo: number | null; payload: PressProfile | FinisherProfile; reason: string }): Promise<string>;
  listDies(includeArchived: boolean): Promise<DieRecord[]>;
  createDie(input: { operationId: string; winkNumber: string; design: DieSpecification; pressVersionId: string; finisherVersionId: string; openingQuantity: number; threshold: number }): Promise<string>;
  saveDesign(input: { id: string; expectedVersion: number; design: DieSpecification; pressVersionId: string; finisherVersionId: string; reason: string | null }): Promise<number>;
  setArchived(input: { id: string; expectedVersion: number; archived: boolean; reason: string }): Promise<number>;
  setThreshold(input: { id: string; expectedVersion: number; threshold: number; reason: string }): Promise<number>;
  history(id: string): Promise<DieHistoryEntry[]>;
  listAlerts(includeClosed: boolean): Promise<DieAlert[]>;
  listPresetPlates(): Promise<PresetPlate[]>;
  assignPlate(input: { operationId: string; dieId: string; expectedVersion: number; presetId: string }): Promise<number>;
  removePlate(input: { operationId: string; dieId: string; expectedVersion: number; reason: string }): Promise<number>;
  replaceDamagedPlate(input: { operationId: string; dieId: string; expectedVersion: number; reason: string; outcome: DamagedOutcome;
    switchDieId: string | null; switchExpectedVersion: number | null }): Promise<number>;
  correctQuantity(input: { operationId: string; dieId: string; expectedVersion: number; newQuantity: number; reason: string }): Promise<number>;
  acknowledgeAlert(input: { alertId: string; expectedVersion: number }): Promise<number>;
  closeAlert(input: { alertId: string; expectedVersion: number; reason: string }): Promise<number>;
  listOrders(includeClosed: boolean): Promise<DieOrder[]>;
  recordOrder(input: { operationId: string; alertId: string; alertExpectedVersion: number; quantity: number; expectedDate: string; reference: string | null }): Promise<string>;
  editOrder(input: { orderId: string; expectedVersion: number; quantity: number; expectedDate: string; reference: string | null; reason: string | null }): Promise<number>;
  cancelOrder(input: { orderId: string; expectedVersion: number; reason: string }): Promise<number>;
  closeOrderRemainder(input: { orderId: string; expectedVersion: number; reason: string }): Promise<number>;
  confirmReceipt(input: { operationId: string; orderId: string; expectedVersion: number; quantity: number; note: string | null }): Promise<number>;
  listAttachments(dieId: string, includeArchived: boolean): Promise<DieAttachment[]>;
  uploadAttachment(input: { operationId: string; dieId: string; logicalName: string; file: File }): Promise<string>;
  setAttachmentArchived(input: { attachmentId: string; expectedVersion: number; archived: boolean; reason: string }): Promise<number>;
  /** A short-lived private download link for a signed-in user. */
  attachmentLink(attachment: DieAttachment): Promise<string>;
}

/** Maps the upload function's response codes (supabase/functions/die-attachment-upload). */
export function uploadErrorCode(code: unknown): DieErrorCode {
  if (code === "PERMISSION_DENIED") return "PERMISSION_DENIED";
  if (code === "TOO_LARGE") return "FILE_TOO_LARGE";
  if (code === "UNSUPPORTED_TYPE" || code === "TYPE_MISMATCH" || code === "EMPTY" || code === "INVALID_FILE") return "FILE_TYPE";
  if (code === "INVALID_NAME" || code === "INVALID_DIE") return "INVALID";
  if (code === "CONFLICT") return "CONFLICT";
  return "FAILED";
}

export function dieErrorCode(error: { code?: string; message?: string } | null | undefined): DieErrorCode {
  const message = error?.message ?? "";
  if (error?.code === "42501" || message.includes("PRINTLAB_PERMISSION_DENIED")) return "PERMISSION_DENIED";
  if (message.includes("PRINTLAB_STALE_RECORD")) return "STALE";
  if (message.includes("PRINTLAB_DIE_DUPLICATE")) return "DUPLICATE";
  if (message.includes("PRINTLAB_PLATE_ASSIGNED")) return "ASSIGNED";
  if (message.includes("PRINTLAB_NO_SPARE")) return "NO_SPARE";
  if (message.includes("PRINTLAB_ORDER_OPEN")) return "ORDER_OPEN";
  if (message.includes("PRINTLAB_BELOW_RECEIVED")) return "BELOW_RECEIVED";
  if (message.includes("PRINTLAB_EXCEEDS_OUTSTANDING")) return "EXCEEDS_OUTSTANDING";
  if (message.includes("PRINTLAB_OPERATION_CONFLICT")) return "CONFLICT";
  if (message.includes("PRINTLAB_INVALID_FILE")) return "FILE_TYPE";
  if (message.includes("PRINTLAB_INVALID_DIE") || message.includes("PRINTLAB_INVALID_PROFILE")) return "INVALID";
  return "FAILED";
}

interface DieRow {
  id: string; name: string; wink_number: string; design: DieSpecification; usable_quantity: number; low_stock_threshold: number;
  archived: boolean; version: number | string; press_profile_version_id: string; finisher_profile_version_id: string;
  press_payload: PressProfile; finisher_payload: FinisherProfile; newer_profile_available: boolean; updated_at: string;
}
interface ProfileRow { profile_id: string; kind: "press" | "finisher"; version_id: string; version_no: number; payload: PressProfile | FinisherProfile; created_at: string }
interface AlertRow {
  id: string; die_type_id: string; die_name: string; wink_number: string; state: DieAlertState; usable_quantity: number; low_stock_threshold: number;
  flagged_quantity: number; flagged_at: string; acknowledged_by_name: string | null; acknowledged_at: string | null; closed_by_name: string | null;
  closed_at: string | null; close_reason: string | null; version: number | string;
}
interface PresetPlateRow {
  preset_id: string; preset_label: string; preset_active: boolean; die_type_id: string | null; die_name: string | null; wink_number: string | null;
  usable_quantity: number | null; assigned_at: string | null;
}
interface OrderRow {
  id: string; alert_id: string; die_type_id: string; die_name: string; wink_number: string; ordered_quantity: number; received_quantity: number;
  outstanding_quantity: number; expected_date: string; overdue: boolean; reference: string | null; status: DieOrderStatus; close_reason: string | null;
  created_by_name: string; created_at: string; updated_at: string; version: number | string;
}
interface AttachmentRow {
  id: string; die_type_id: string; logical_name: string; version_no: number; latest: boolean; file_name: string; mime_type: string; size_bytes: number | string;
  sha256: string; storage_path: string; uploaded_by_name: string; uploaded_at: string; archived: boolean; archived_at: string | null; version: number | string;
}
interface HistoryRow {
  entry_kind: "record" | "quantity" | "plate" | "alert" | "order" | "file"; action: string; record_version: number | string | null; quantity_before: number | null; quantity_after: number | null;
  threshold_before: number | null; threshold_after: number | null; reason: string | null; actor_name: string; created_at: string;
}

export function mapDieRow(row: DieRow): DieRecord {
  return {
    id: row.id, name: row.name, winkNumber: row.wink_number, design: row.design, usableQuantity: row.usable_quantity,
    lowStockThreshold: row.low_stock_threshold, archived: row.archived, version: Number(row.version),
    pressVersionId: row.press_profile_version_id, finisherVersionId: row.finisher_profile_version_id,
    pressPayload: row.press_payload, finisherPayload: row.finisher_payload, newerProfileAvailable: row.newer_profile_available, updatedAt: row.updated_at,
  };
}

export class SupabaseDieAdapter implements DieLibraryProvider {
  constructor(private readonly client: SupabaseBrowserClient = getSupabaseBrowserClient()) {}

  private async call<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const result: { data: unknown; error: { code?: string; message?: string } | null } = await this.client.rpc(name, args);
    if (result.error) throw new DieOperationError(dieErrorCode(result.error));
    return result.data as T;
  }

  async sessionUserId(): Promise<string | null> {
    const { data } = await this.client.auth.getSession();
    return data.session?.user.id ?? null;
  }

  async access(): Promise<DieAccess> {
    const rows = await this.call<{ permission_codes: string[] | null; assurance_level: string }[] | null>("get_my_access_context", {});
    const context = rows?.[0];
    return { permissionCodes: context?.permission_codes ?? [], mfaVerified: context?.assurance_level === "aal2" };
  }

  async listProfiles(): Promise<ActiveProfile[]> {
    const rows = await this.call<ProfileRow[]>("list_die_machine_profiles", {});
    return rows.map((row) => ({ profileId: row.profile_id, kind: row.kind, versionId: row.version_id, versionNo: row.version_no, payload: row.payload, createdAt: row.created_at }));
  }

  publishProfile(input: Parameters<DieLibraryProvider["publishProfile"]>[0]): Promise<string> {
    return this.call<string>("publish_die_machine_profile_version", {
      p_profile_id: input.profileId, p_kind: input.kind, p_expected_version_no: input.expectedVersionNo, p_payload: input.payload, p_reason: input.reason,
    });
  }

  async listDies(includeArchived: boolean): Promise<DieRecord[]> {
    const rows = await this.call<DieRow[]>("list_die_types", { p_include_archived: includeArchived });
    return rows.map(mapDieRow);
  }

  createDie(input: Parameters<DieLibraryProvider["createDie"]>[0]): Promise<string> {
    return this.call<string>("create_die_type", {
      p_operation_id: input.operationId, p_wink_number: input.winkNumber, p_design: input.design, p_press_version: input.pressVersionId,
      p_finisher_version: input.finisherVersionId, p_opening_quantity: input.openingQuantity, p_threshold: input.threshold,
    });
  }

  async saveDesign(input: Parameters<DieLibraryProvider["saveDesign"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("save_die_design", {
      p_id: input.id, p_expected_version: input.expectedVersion, p_design: input.design, p_press_version: input.pressVersionId,
      p_finisher_version: input.finisherVersionId, p_reason: input.reason,
    }));
  }

  async setArchived(input: Parameters<DieLibraryProvider["setArchived"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("set_die_archived", { p_id: input.id, p_expected_version: input.expectedVersion, p_archived: input.archived, p_reason: input.reason }));
  }

  async setThreshold(input: Parameters<DieLibraryProvider["setThreshold"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("set_die_threshold", { p_id: input.id, p_expected_version: input.expectedVersion, p_threshold: input.threshold, p_reason: input.reason }));
  }

  async listAlerts(includeClosed: boolean): Promise<DieAlert[]> {
    const rows = await this.call<AlertRow[]>("list_die_alerts", { p_include_closed: includeClosed });
    return rows.map((row) => ({
      id: row.id, dieTypeId: row.die_type_id, dieName: row.die_name, winkNumber: row.wink_number, state: row.state, usableQuantity: row.usable_quantity,
      lowStockThreshold: row.low_stock_threshold, flaggedQuantity: row.flagged_quantity, flaggedAt: row.flagged_at, acknowledgedByName: row.acknowledged_by_name,
      acknowledgedAt: row.acknowledged_at, closedByName: row.closed_by_name, closedAt: row.closed_at, closeReason: row.close_reason, version: Number(row.version),
    }));
  }

  async listPresetPlates(): Promise<PresetPlate[]> {
    const rows = await this.call<PresetPlateRow[]>("list_die_preset_assignments", {});
    return rows.map((row) => ({
      presetId: row.preset_id, presetLabel: row.preset_label, presetActive: row.preset_active, dieTypeId: row.die_type_id, dieName: row.die_name,
      winkNumber: row.wink_number, usableQuantity: row.usable_quantity, assignedAt: row.assigned_at,
    }));
  }

  async assignPlate(input: Parameters<DieLibraryProvider["assignPlate"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("assign_die_plate", { p_operation_id: input.operationId, p_die_id: input.dieId, p_expected_version: input.expectedVersion, p_preset_id: input.presetId }));
  }

  async removePlate(input: Parameters<DieLibraryProvider["removePlate"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("remove_die_plate", { p_operation_id: input.operationId, p_die_id: input.dieId, p_expected_version: input.expectedVersion, p_reason: input.reason }));
  }

  async replaceDamagedPlate(input: Parameters<DieLibraryProvider["replaceDamagedPlate"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("replace_damaged_plate", {
      p_operation_id: input.operationId, p_die_id: input.dieId, p_expected_version: input.expectedVersion, p_reason: input.reason, p_outcome: input.outcome,
      p_switch_die_id: input.switchDieId, p_switch_expected_version: input.switchExpectedVersion,
    }));
  }

  async correctQuantity(input: Parameters<DieLibraryProvider["correctQuantity"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("correct_die_quantity", {
      p_operation_id: input.operationId, p_die_id: input.dieId, p_expected_version: input.expectedVersion, p_new_quantity: input.newQuantity, p_reason: input.reason,
    }));
  }

  async acknowledgeAlert(input: Parameters<DieLibraryProvider["acknowledgeAlert"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("acknowledge_die_alert", { p_alert_id: input.alertId, p_expected_version: input.expectedVersion }));
  }

  async closeAlert(input: Parameters<DieLibraryProvider["closeAlert"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("close_die_alert", { p_alert_id: input.alertId, p_expected_version: input.expectedVersion, p_reason: input.reason }));
  }

  async listOrders(includeClosed: boolean): Promise<DieOrder[]> {
    const rows = await this.call<OrderRow[]>("list_die_orders", { p_include_closed: includeClosed });
    return rows.map((row) => ({
      id: row.id, alertId: row.alert_id, dieTypeId: row.die_type_id, dieName: row.die_name, winkNumber: row.wink_number, orderedQuantity: row.ordered_quantity,
      receivedQuantity: row.received_quantity, outstandingQuantity: row.outstanding_quantity, expectedDate: row.expected_date, overdue: row.overdue,
      reference: row.reference, status: row.status, closeReason: row.close_reason, createdByName: row.created_by_name, createdAt: row.created_at,
      updatedAt: row.updated_at, version: Number(row.version),
    }));
  }

  async recordOrder(input: Parameters<DieLibraryProvider["recordOrder"]>[0]): Promise<string> {
    return this.call<string>("record_die_order", {
      p_operation_id: input.operationId, p_alert_id: input.alertId, p_alert_expected_version: input.alertExpectedVersion, p_quantity: input.quantity,
      p_expected_date: input.expectedDate, p_reference: input.reference,
    });
  }

  async editOrder(input: Parameters<DieLibraryProvider["editOrder"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("edit_die_order", {
      p_order_id: input.orderId, p_expected_version: input.expectedVersion, p_quantity: input.quantity, p_expected_date: input.expectedDate,
      p_reference: input.reference, p_reason: input.reason,
    }));
  }

  async cancelOrder(input: Parameters<DieLibraryProvider["cancelOrder"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("cancel_die_order", { p_order_id: input.orderId, p_expected_version: input.expectedVersion, p_reason: input.reason }));
  }

  async closeOrderRemainder(input: Parameters<DieLibraryProvider["closeOrderRemainder"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("close_die_order_remainder", { p_order_id: input.orderId, p_expected_version: input.expectedVersion, p_reason: input.reason }));
  }

  async confirmReceipt(input: Parameters<DieLibraryProvider["confirmReceipt"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("confirm_die_receipt", {
      p_operation_id: input.operationId, p_order_id: input.orderId, p_expected_version: input.expectedVersion, p_quantity: input.quantity, p_note: input.note,
    }));
  }

  async listAttachments(dieId: string, includeArchived: boolean): Promise<DieAttachment[]> {
    const rows = await this.call<AttachmentRow[]>("list_die_attachments", { p_die_id: dieId, p_include_archived: includeArchived });
    return rows.map((row) => ({
      id: row.id, dieTypeId: row.die_type_id, logicalName: row.logical_name, versionNo: row.version_no, latest: row.latest, fileName: row.file_name,
      mimeType: row.mime_type, sizeBytes: Number(row.size_bytes), sha256: row.sha256, storagePath: row.storage_path, uploadedByName: row.uploaded_by_name,
      uploadedAt: row.uploaded_at, archived: row.archived, archivedAt: row.archived_at, version: Number(row.version),
    }));
  }

  async uploadAttachment(input: Parameters<DieLibraryProvider["uploadAttachment"]>[0]): Promise<string> {
    const body = new FormData();
    body.set("operationId", input.operationId);
    body.set("dieId", input.dieId);
    body.set("logicalName", input.logicalName);
    body.set("file", input.file, input.file.name);
    const result = await this.client.functions.invoke<{ attachmentId?: string }>("die-attachment-upload", { body });
    if (result.error) {
      const context: unknown = (result.error as { context?: unknown }).context;
      let code: unknown = null;
      if (context instanceof Response) { try { code = ((await context.json()) as { code?: unknown }).code; } catch { code = null; } }
      throw new DieOperationError(uploadErrorCode(code));
    }
    if (typeof result.data?.attachmentId !== "string") throw new DieOperationError("FAILED");
    return result.data.attachmentId;
  }

  async setAttachmentArchived(input: Parameters<DieLibraryProvider["setAttachmentArchived"]>[0]): Promise<number> {
    return Number(await this.call<number | string>("set_die_attachment_archived", {
      p_attachment_id: input.attachmentId, p_expected_version: input.expectedVersion, p_archived: input.archived, p_reason: input.reason,
    }));
  }

  async attachmentLink(attachment: DieAttachment): Promise<string> {
    const { data, error } = await this.client.storage.from("die-attachments").createSignedUrl(attachment.storagePath, 60, { download: attachment.fileName });
    if (error) throw new DieOperationError("FAILED");
    return data.signedUrl;
  }

  async history(id: string): Promise<DieHistoryEntry[]> {
    const rows = await this.call<HistoryRow[]>("list_die_type_history", { p_id: id });
    return rows.map((row) => ({
      entryKind: row.entry_kind, action: row.action, recordVersion: row.record_version === null ? null : Number(row.record_version),
      quantityBefore: row.quantity_before, quantityAfter: row.quantity_after, thresholdBefore: row.threshold_before, thresholdAfter: row.threshold_after,
      reason: row.reason, actorName: row.actor_name, createdAt: row.created_at,
    }));
  }
}
