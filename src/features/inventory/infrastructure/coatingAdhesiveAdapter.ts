import { getSupabaseBrowserClient, type SupabaseBrowserClient } from "../../../shared/api/supabaseBrowserClient";

export interface CoatingProduct {
  id: string; version: number; displayName: string; location: string;
  lowStockCount: number; kilogramsPerContainer: number; archived: boolean; fullContainerCount: number | null;
}
export interface CoatingProvider {
  list(includeArchived: boolean): Promise<CoatingProduct[]>;
  save(product: Omit<CoatingProduct, "archived" | "fullContainerCount">): Promise<void>;
  archive(product: CoatingProduct): Promise<void>;
}
interface Row {
  id: string; version: number | string; display_name: string; storage_location: string;
  low_stock_count: number; is_archived: boolean;
  coating_adhesive_specifications: Specification | Specification[];
}
interface Specification { kilograms_per_container: number | string; coating_adhesive_stock: { full_container_count: number } | { full_container_count: number }[] | null }
export class CoatingAdapter implements CoatingProvider {
  constructor(private readonly client: SupabaseBrowserClient = getSupabaseBrowserClient()) {}
  async list(includeArchived: boolean): Promise<CoatingProduct[]> {
    let query = this.client.from("material_products")
      .select("id,version,display_name,storage_location,low_stock_count,is_archived,coating_adhesive_specifications!inner(kilograms_per_container,coating_adhesive_stock(full_container_count))")
      .eq("product_kind", "coating_adhesive").order("display_name");
    if (!includeArchived) query = query.eq("is_archived", false);
    const { data, error } = await query;
    if (error) throw new Error("LOAD_FAILED");
    return (data as unknown as Row[]).map((row) => {
      const spec = Array.isArray(row.coating_adhesive_specifications) ? row.coating_adhesive_specifications[0] : row.coating_adhesive_specifications;
      if (!spec) throw new Error("LOAD_FAILED");
      const stock = Array.isArray(spec.coating_adhesive_stock) ? spec.coating_adhesive_stock[0] : spec.coating_adhesive_stock;
      return { id: row.id, version: Number(row.version), displayName: row.display_name,
        location: row.storage_location, lowStockCount: row.low_stock_count,
        kilogramsPerContainer: Number(spec.kilograms_per_container), archived: row.is_archived,
        fullContainerCount: stock?.full_container_count ?? null };
    });
  }
  async save(product: Omit<CoatingProduct, "archived" | "fullContainerCount">): Promise<void> {
    const { error } = await this.client.rpc("save_coating_adhesive_product", {
      product_id: product.id || null, expected_version: product.id ? product.version : null,
      display_name: product.displayName, storage_location: product.location,
      low_stock_count: product.lowStockCount, kilograms_per_container: product.kilogramsPerContainer,
    });
    if (error) throw new Error("SAVE_FAILED");
  }
  async archive(product: CoatingProduct): Promise<void> {
    const { error } = await this.client.rpc("set_coating_adhesive_product_archived", {
      product_id: product.id, expected_version: product.version, requested_archived: !product.archived,
    });
    if (error) throw new Error("SAVE_FAILED");
  }
}
