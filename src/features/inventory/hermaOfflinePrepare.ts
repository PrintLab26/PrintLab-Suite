import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { SupabaseInventoryAdapter } from "./infrastructure/supabaseInventoryAdapter";
import { offlineSessionId } from "./offlineSync";
import { saveHermaSnapshot, type HermaOfflineSnapshot } from "./hermaOfflineStore";

/** Prepare only the current authenticated session. Never clear existing drafts. */
export async function prepareHermaOffline(): Promise<HermaOfflineSnapshot> {
  if (!navigator.onLine) throw new Error("HERMA_OFFLINE");
  const client = getSupabaseBrowserClient();
  const { data: sessionData } = await client.auth.getSession();
  const session = sessionData.session;
  if (!session) throw new Error("HERMA_SESSION_REQUIRED");
  const sessionId = offlineSessionId(session.access_token);
  const access = await client.rpc("get_my_access_context") as { data: { session_reference: string }[] | null; error: unknown };
  if (access.error || access.data?.[0]?.session_reference !== sessionId) throw new Error("HERMA_SESSION_REQUIRED");
  const preparation = await client.rpc("prepare_herma_offline") as { data: { id?: string; preparedAt?: string } | null; error: unknown };
  if (preparation.error || !preparation.data?.id || !preparation.data.preparedAt) throw new Error("HERMA_PREPARATION_FAILED");
  const [products, mappingRows, widthRows, orderRows] = await Promise.all([
    new SupabaseInventoryAdapter(client).listSubstrateProducts(),
    client.from("herma_product_mappings").select("barcode,default_product_id,is_active,version"),
    client.from("herma_product_mapping_widths").select("barcode,product_id"),
    client.from("inventory_orders").select("id,product_id,ordered_count,received_count,ordered_metres_per_roll,version,supplier_reference").eq("is_closed", false),
  ]);
  if (mappingRows.error || widthRows.error || orderRows.error) throw new Error("HERMA_PREPARATION_FAILED");
  const productList = products.map(p => ({ id: p.id, name: p.displayName, widthMm: p.widthMm, version: p.version, template: {
    displayName: p.displayName, supplierManufacturer: p.supplierManufacturer, supplierProductCode: p.supplierProductCode,
    reportingGroup: p.reportingGroup, storageLocation: p.storageLocation, lowStockCount: p.lowStockCount, technicalNotes: p.technicalNotes,
    materialFamily: p.materialFamily, appearance: p.appearance, thicknessMicrometres: p.thicknessMicrometres,
    grammageGPerM2: p.grammageGPerM2, treatmentSpecification: p.treatmentSpecification, coreDiameterMm: p.coreDiameterMm,
    faceMaterialCode: p.faceMaterialCode, adhesiveCode: p.adhesiveCode, linerCode: p.linerCode,
  } }));
  const widths = widthRows.data as { barcode: string; product_id: string }[];
  const mappings = (mappingRows.data as { barcode: string; default_product_id: string; is_active: boolean; version: number | string }[]).map(m => ({
    barcode: m.barcode, defaultProductId: m.default_product_id, active: m.is_active, version: Number(m.version),
    products: widths.filter(w => w.barcode === m.barcode).map(w => {
      const product = productList.find(p => p.id === w.product_id);
      return { productId: w.product_id, widthMm: product?.widthMm ?? 0, active: !!product };
    }),
  }));
  const orders = (orderRows.data as { id: string; product_id: string; ordered_count: number; received_count: number; ordered_metres_per_roll: number | null; version: number | string; supplier_reference: string | null }[])
    .filter(o => o.ordered_metres_per_roll !== null && o.ordered_count > o.received_count)
    .map(o => ({ id: o.id, productId: o.product_id, remaining: o.ordered_count - o.received_count, length: Number(o.ordered_metres_per_roll), version: Number(o.version), reference: o.supplier_reference ?? o.id }));
  const snapshot: HermaOfflineSnapshot = { userId: session.user.id, sessionId, preparationId: preparation.data.id, preparedAt: preparation.data.preparedAt, products: productList, mappings, orders };
  await saveHermaSnapshot(snapshot);
  return snapshot;
}
