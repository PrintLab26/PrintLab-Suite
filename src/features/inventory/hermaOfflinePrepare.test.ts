import { beforeEach, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { loadHermaSnapshot } from "./hermaOfflineStore";
import { prepareHermaOffline } from "./hermaOfflinePrepare";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), getSession: vi.fn(), products: vi.fn() }));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({ getSupabaseBrowserClient: () => ({ rpc: mocks.rpc, from: mocks.from, auth: { getSession: mocks.getSession } }) }));
vi.mock("./infrastructure/supabaseInventoryAdapter", () => ({ SupabaseInventoryAdapter: class { listSubstrateProducts = mocks.products; } }));
const token = `x.${btoa(JSON.stringify({ session_id: "session" }))}.x`;
beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  mocks.rpc.mockReset(); mocks.from.mockReset(); mocks.getSession.mockReset(); mocks.products.mockReset();
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "operator" }, access_token: token } } });
  mocks.rpc.mockImplementation((name: string) => Promise.resolve(name === "get_my_access_context"
    ? { data: [{ session_reference: "session" }], error: null }
    : { data: { id: "prep", preparedAt: "2026-12-10T00:00:00Z" }, error: null }));
  mocks.products.mockResolvedValue([{ id: "p", displayName: "TEST ONLY", widthMm: 330, version: 4 }]);
  mocks.from.mockImplementation((name: string) => {
    const data: Record<string, unknown[]> = {
      herma_product_mappings: [{ barcode: "0000000000000", default_product_id: "p", is_active: true, version: 3 }],
      herma_product_mapping_widths: [{ barcode: "0000000000000", product_id: "p" }],
      inventory_orders: [{ id: "o", product_id: "p", ordered_count: 3, received_count: 1, ordered_metres_per_roll: 4000, version: 2, supplier_reference: null }],
    };
    const query = { select: vi.fn(), eq: vi.fn(), then: (resolve: (v: unknown) => void) => Promise.resolve({ data: data[name], error: null }).then(resolve) };
    query.select.mockReturnValue(query); query.eq.mockReturnValue(query); return query;
  });
});

it("stores a server-issued preparation and versioned mappings for the named session", async () => {
  const result = await prepareHermaOffline();
  expect(result).toMatchObject({ userId: "operator", sessionId: "session", preparationId: "prep", mappings: [{ version: 3, products: [{ productId: "p", widthMm: 330, active: true }] }], orders: [{ remaining: 2, version: 2 }] });
  expect(await loadHermaSnapshot("operator", "session")).toEqual(result);
});

it("does not replace a cached snapshot if preparation is denied", async () => {
  const prior = await prepareHermaOffline();
  mocks.rpc.mockImplementation((name: string) => Promise.resolve(name === "get_my_access_context"
    ? { data: [{ session_reference: "session" }], error: null }
    : { data: null, error: { message: "denied" } }));
  await expect(prepareHermaOffline()).rejects.toThrow("HERMA_PREPARATION_FAILED");
  expect(await loadHermaSnapshot("operator", "session")).toEqual(prior);
});
