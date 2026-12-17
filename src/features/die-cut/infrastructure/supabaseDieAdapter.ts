import { getSupabaseBrowserClient, type SupabaseBrowserClient } from "../../../shared/api/supabaseBrowserClient";
import type { DieSpecification, FinisherProfile, PressProfile } from "../../../domain/die-cut/engine";

// Slice 3 server adapter for the Die Library (architecture §5). Every call goes
// through the security-definer RPCs in 20261217090000_die_library_foundation.sql.

export type DieErrorCode = "PERMISSION_DENIED" | "STALE" | "DUPLICATE" | "INVALID" | "CONFLICT" | "FAILED";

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

export interface DieHistoryEntry {
  entryKind: "record" | "quantity";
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
  listProfiles(): Promise<ActiveProfile[]>;
  publishProfile(input: { profileId: string; kind: "press" | "finisher"; expectedVersionNo: number | null; payload: PressProfile | FinisherProfile; reason: string }): Promise<string>;
  listDies(includeArchived: boolean): Promise<DieRecord[]>;
  createDie(input: { operationId: string; winkNumber: string; design: DieSpecification; pressVersionId: string; finisherVersionId: string; openingQuantity: number; threshold: number }): Promise<string>;
  saveDesign(input: { id: string; expectedVersion: number; design: DieSpecification; pressVersionId: string; finisherVersionId: string; reason: string | null }): Promise<number>;
  setArchived(input: { id: string; expectedVersion: number; archived: boolean; reason: string }): Promise<number>;
  setThreshold(input: { id: string; expectedVersion: number; threshold: number; reason: string }): Promise<number>;
  history(id: string): Promise<DieHistoryEntry[]>;
}

export function dieErrorCode(error: { code?: string; message?: string } | null | undefined): DieErrorCode {
  const message = error?.message ?? "";
  if (error?.code === "42501" || message.includes("PRINTLAB_PERMISSION_DENIED")) return "PERMISSION_DENIED";
  if (message.includes("PRINTLAB_STALE_RECORD")) return "STALE";
  if (message.includes("PRINTLAB_DIE_DUPLICATE")) return "DUPLICATE";
  if (message.includes("PRINTLAB_OPERATION_CONFLICT")) return "CONFLICT";
  if (message.includes("PRINTLAB_INVALID_DIE") || message.includes("PRINTLAB_INVALID_PROFILE")) return "INVALID";
  return "FAILED";
}

interface DieRow {
  id: string; name: string; wink_number: string; design: DieSpecification; usable_quantity: number; low_stock_threshold: number;
  archived: boolean; version: number | string; press_profile_version_id: string; finisher_profile_version_id: string;
  press_payload: PressProfile; finisher_payload: FinisherProfile; newer_profile_available: boolean; updated_at: string;
}
interface ProfileRow { profile_id: string; kind: "press" | "finisher"; version_id: string; version_no: number; payload: PressProfile | FinisherProfile; created_at: string }
interface HistoryRow {
  entry_kind: "record" | "quantity"; action: string; record_version: number | string | null; quantity_before: number | null; quantity_after: number | null;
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

  async history(id: string): Promise<DieHistoryEntry[]> {
    const rows = await this.call<HistoryRow[]>("list_die_type_history", { p_id: id });
    return rows.map((row) => ({
      entryKind: row.entry_kind, action: row.action, recordVersion: row.record_version === null ? null : Number(row.record_version),
      quantityBefore: row.quantity_before, quantityAfter: row.quantity_after, thresholdBefore: row.threshold_before, thresholdAfter: row.threshold_after,
      reason: row.reason, actorName: row.actor_name, createdAt: row.created_at,
    }));
  }
}
