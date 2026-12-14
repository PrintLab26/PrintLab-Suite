import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { HermaMappingSettingsPage } from "./HermaMappingSettingsPage";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), products: vi.fn() }));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({ getSupabaseBrowserClient: () => ({ rpc: mocks.rpc, from: mocks.from }) }));
vi.mock("./infrastructure/supabaseInventoryAdapter", () => ({ SupabaseInventoryAdapter: class { listSubstrateProducts = mocks.products; } }));

it("creates an active mapping only after an EAN and a standard width are selected", async () => {
  mocks.products.mockResolvedValue([{ id: "p", displayName: "TEST ONLY", widthMm: 330 }]);
  mocks.from.mockImplementation(() => ({ select: () => Promise.resolve({ data: [], error: null }) }));
  mocks.rpc.mockResolvedValue({ data: 1, error: null });
  const user = userEvent.setup(); render(<I18nProvider><HermaMappingSettingsPage /></I18nProvider>);
  await user.type(await screen.findByLabelText("HERMA EAN-13 barcode"), "0000000000000");
  await user.click(await screen.findByRole("checkbox", { name: /TEST ONLY/ }));
  await user.selectOptions(screen.getByLabelText("Standard width"), "p");
  expect(mocks.rpc).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Save mapping" }));
  await waitFor(() => { expect(mocks.rpc).toHaveBeenCalledWith("save_herma_mapping", { p_barcode: "0000000000000", p_default: "p", p_products: ["p"], p_expected_version: null, p_active: true }); });
  expect(await screen.findByRole("status")).toHaveTextContent("Mapping saved");
});
