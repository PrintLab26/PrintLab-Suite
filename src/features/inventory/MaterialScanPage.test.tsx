import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { MaterialScanPage } from "./MaterialScanPage";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), products: vi.fn(), from: vi.fn() }));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({ getSupabaseBrowserClient: () => ({ rpc: mocks.rpc, from: mocks.from }) }));
vi.mock("./infrastructure/supabaseInventoryAdapter", () => ({ SupabaseInventoryAdapter: class { listSubstrateProducts = mocks.products; } }));
vi.mock("./infrastructure/coatingAdhesiveAdapter", () => ({ CoatingAdapter: class { list = vi.fn(); } }));

it("rejects invalid scans and requires review and confirmation before a QR pick", async () => {
  const user = userEvent.setup();
  const id = "11111111-1111-4111-8111-111111111111";
  mocks.rpc.mockReset().mockImplementation((name: string) => name === "resolve_material_qr"
    ? Promise.resolve({ data: [{ product_id: "p", product_kind: "substrate", action: "pick" }], error: null })
    : Promise.resolve({ error: null }));
  mocks.products.mockResolvedValue([{ id: "p", displayName: "Synthetic", widthMm: 330, storageLocation: "A", stockGroups: [{ id: "g", metresPerRoll: 4000, fullRollCount: 2 }] }]);
  render(<I18nProvider><MaterialScanPage /></I18nProvider>);
  await user.type(screen.getByLabelText("Scanner input"), "invalid");
  await user.click(screen.getByRole("button", { name: "Open scanned code" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("No stock was changed");
  expect(mocks.rpc).not.toHaveBeenCalled();
  await user.clear(screen.getByLabelText("Scanner input"));
  await user.type(screen.getByLabelText("Scanner input"), `printlab-material:v1:${id}`);
  await user.click(screen.getByRole("button", { name: "Open scanned code" }));
  expect(await screen.findByText("Pick · Synthetic · 330 mm")).toBeInTheDocument();
  expect(mocks.rpc).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "Review pick" }));
  expect(screen.getByText("Stock decrease: 1 × 4000 m")).toBeInTheDocument();
  expect(mocks.rpc).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "Confirm pick" }));
  await waitFor(() => { expect(mocks.rpc).toHaveBeenCalledWith("pick_inventory_qr", expect.objectContaining({ product_id: "p", qr_id: id, stock_group_id: "g" })); });
  expect(await screen.findByRole("status")).toHaveTextContent("Movement confirmed");
});

it.each(["receive", "pick"] as const)("opening and cancelling a %s scan does not submit a movement", async (action) => {
  const user = userEvent.setup(); const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  mocks.rpc.mockReset().mockResolvedValue({data:[{product_id:"p",product_kind:"substrate",action}],error:null});
  mocks.products.mockResolvedValue([{id:"p",displayName:"Synthetic",widthMm:330,storageLocation:"A",stockGroups:[{id:"g",metresPerRoll:4000,fullRollCount:2}]}]);
  const query = { select: vi.fn(), eq: vi.fn(), then: (resolve:(value:unknown)=>void) => Promise.resolve({data:[],error:null}).then(resolve) };
  query.select.mockReturnValue(query); query.eq.mockReturnValue(query); mocks.from.mockReturnValue(query);
  render(<I18nProvider><MaterialScanPage /></I18nProvider>);
  await user.type(screen.getByLabelText("Scanner input"),`printlab-material:v1:${id}`);
  await user.click(screen.getByRole("button",{name:"Open scanned code"}));
  await user.click(await screen.findByRole("button",{name:"Cancel"}));
  expect(screen.getByLabelText("Scanner input")).toBeInTheDocument();
  expect(mocks.rpc.mock.calls.map((call: unknown[])=>call[0])).toEqual(["resolve_material_qr"]);
});
