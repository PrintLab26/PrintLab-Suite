import { getSupabaseBrowserClient, type SupabaseBrowserClient } from "../../../shared/api/supabaseBrowserClient";

export interface SubstrateProduct {
  readonly id: string;
  readonly version: number;
  readonly displayName: string;
  readonly supplierManufacturer: string;
  readonly supplierProductCode: string;
  readonly reportingGroup: string;
  readonly storageLocation: string;
  readonly lowStockCount: number;
  readonly technicalNotes: string;
  readonly archived: boolean;
  readonly widthMm: number;
  readonly materialFamily: string;
  readonly appearance: string;
  readonly thicknessMicrometres: number | null;
  readonly grammageGPerM2: number | null;
  readonly treatmentSpecification: string;
  readonly coreDiameterMm: number | null;
  readonly faceMaterialCode: string;
  readonly adhesiveCode: string;
  readonly linerCode: string;
  readonly stockGroups: readonly { readonly id: string; readonly metresPerRoll: number; readonly fullRollCount: number }[];
}

export interface SaveSubstrateProductInput extends Omit<SubstrateProduct, "id" | "version" | "archived" | "stockGroups"> {
  readonly id?: string;
  readonly expectedVersion?: number;
}

export interface InventoryProvider {
  listSubstrateProducts(includeArchived?: boolean): Promise<readonly SubstrateProduct[]>;
  saveSubstrateProduct(input: SaveSubstrateProductInput): Promise<string>;
  setSubstrateProductArchived(id: string, expectedVersion: number, archived: boolean): Promise<number>;
}

export type InventoryErrorCode =
  | "PERMISSION_DENIED"
  | "INVALID_SUBSTRATE_PRODUCT"
  | "SUBSTRATE_PRODUCT_NOT_FOUND"
  | "VERSION_CONFLICT"
  | "INVENTORY_OPERATION_FAILED";

export class InventoryError extends Error {
  constructor(readonly code: InventoryErrorCode) {
    super(code);
    this.name = "InventoryError";
  }
}

interface SubstrateSpecificationRow {
  width_mm: number | string;
  material_family: string | null;
  appearance: string | null;
  thickness_micrometres: number | string | null;
  grammage_g_per_m2: number | string | null;
  treatment_specification: string | null;
  core_diameter_mm: number | string | null;
  face_material_code: string | null;
  adhesive_code: string | null;
  liner_code: string | null;
  substrate_stock_groups: { id: string; metres_per_roll: number; full_roll_count: number }[];
}

interface SubstrateProductRow {
  id: string;
  version: number | string;
  display_name: string;
  supplier_manufacturer: string | null;
  supplier_product_code: string | null;
  reporting_group: string | null;
  storage_location: string;
  low_stock_count: number;
  technical_notes: string | null;
  is_archived: boolean;
  substrate_specifications: SubstrateSpecificationRow | SubstrateSpecificationRow[];
}

function optionalNumber(value: number | string | null): number | null {
  return value === null ? null : Number(value);
}

function inventoryError(message: string): InventoryError {
  if (message.includes("PRINTLAB_PERMISSION_DENIED")) return new InventoryError("PERMISSION_DENIED");
  if (message.includes("PRINTLAB_INVALID_SUBSTRATE_PRODUCT")) return new InventoryError("INVALID_SUBSTRATE_PRODUCT");
  if (message.includes("PRINTLAB_SUBSTRATE_PRODUCT_NOT_FOUND")) return new InventoryError("SUBSTRATE_PRODUCT_NOT_FOUND");
  if (message.includes("PRINTLAB_VERSION_CONFLICT")) return new InventoryError("VERSION_CONFLICT");
  return new InventoryError("INVENTORY_OPERATION_FAILED");
}

export class SupabaseInventoryAdapter implements InventoryProvider {
  constructor(private readonly client: SupabaseBrowserClient = getSupabaseBrowserClient()) {}

  async listSubstrateProducts(includeArchived = false): Promise<readonly SubstrateProduct[]> {
    let query = this.client
      .from("material_products")
      .select(`
        id, version, display_name, supplier_manufacturer, supplier_product_code,
        reporting_group, storage_location, low_stock_count, technical_notes, is_archived,
        substrate_specifications!inner (
          width_mm, material_family, appearance, thickness_micrometres,
          grammage_g_per_m2, treatment_specification, core_diameter_mm,
          face_material_code, adhesive_code, liner_code,
          substrate_stock_groups (id, metres_per_roll, full_roll_count)
        )
      `)
      .eq("product_kind", "substrate")
      .order("display_name")
      .order("width_mm", { referencedTable: "substrate_specifications" });
    if (!includeArchived) query = query.eq("is_archived", false);
    const { data, error } = await query;
    if (error) throw inventoryError(error.message);

    return (data as unknown as SubstrateProductRow[]).map((row) => {
      const specification = Array.isArray(row.substrate_specifications)
        ? row.substrate_specifications[0]
        : row.substrate_specifications;
      if (!specification) throw new InventoryError("INVENTORY_OPERATION_FAILED");
      return {
        id: row.id,
        version: Number(row.version),
        displayName: row.display_name,
        supplierManufacturer: row.supplier_manufacturer ?? "",
        supplierProductCode: row.supplier_product_code ?? "",
        reportingGroup: row.reporting_group ?? "",
        storageLocation: row.storage_location,
        lowStockCount: row.low_stock_count,
        technicalNotes: row.technical_notes ?? "",
        archived: row.is_archived,
        widthMm: Number(specification.width_mm),
        materialFamily: specification.material_family ?? "",
        appearance: specification.appearance ?? "",
        thicknessMicrometres: optionalNumber(specification.thickness_micrometres),
        grammageGPerM2: optionalNumber(specification.grammage_g_per_m2),
        treatmentSpecification: specification.treatment_specification ?? "",
        coreDiameterMm: optionalNumber(specification.core_diameter_mm),
        faceMaterialCode: specification.face_material_code ?? "",
        adhesiveCode: specification.adhesive_code ?? "",
        linerCode: specification.liner_code ?? "",
        stockGroups: specification.substrate_stock_groups.map((group) => ({
          id: group.id, metresPerRoll: group.metres_per_roll, fullRollCount: group.full_roll_count,
        })).sort((a, b) => a.metresPerRoll - b.metresPerRoll),
      };
    });
  }

  async saveSubstrateProduct(input: SaveSubstrateProductInput): Promise<string> {
    const response = await this.client.rpc("save_substrate_product", {
      product_id: input.id ?? null,
      expected_version: input.expectedVersion ?? null,
      display_name: input.displayName,
      supplier_manufacturer: input.supplierManufacturer,
      supplier_product_code: input.supplierProductCode,
      reporting_group: input.reportingGroup,
      storage_location: input.storageLocation,
      low_stock_count: input.lowStockCount,
      technical_notes: input.technicalNotes,
      width_mm: input.widthMm,
      material_family: input.materialFamily,
      appearance: input.appearance,
      thickness_micrometres: input.thicknessMicrometres,
      grammage_g_per_m2: input.grammageGPerM2,
      treatment_specification: input.treatmentSpecification,
      core_diameter_mm: input.coreDiameterMm,
      face_material_code: input.faceMaterialCode,
      adhesive_code: input.adhesiveCode,
      liner_code: input.linerCode,
    }) as { data: unknown; error: { message: string } | null };
    if (response.error) throw inventoryError(response.error.message);
    const data = response.data;
    if (typeof data !== "string") throw new InventoryError("INVENTORY_OPERATION_FAILED");
    return data;
  }

  async setSubstrateProductArchived(id: string, expectedVersion: number, archived: boolean): Promise<number> {
    const response = await this.client.rpc("set_substrate_product_archived", {
      product_id: id,
      expected_version: expectedVersion,
      requested_archived: archived,
    }) as { data: unknown; error: { message: string } | null };
    if (response.error) throw inventoryError(response.error.message);
    const data = response.data;
    const version = Number(data);
    if (!Number.isSafeInteger(version)) throw new InventoryError("INVENTORY_OPERATION_FAILED");
    return version;
  }
}
