import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { StockCorrectionPage } from "./StockCorrectionPage";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({ getSupabaseBrowserClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("./infrastructure/supabaseInventoryAdapter", () => ({ SupabaseInventoryAdapter: class { listSubstrateProducts() { return Promise.resolve([{ id: "p", displayName: "Test", widthMm: 330, stockGroups: [{ id: "g", metresPerRoll: 4000, fullRollCount: 5 }] }]); } } }));
vi.mock("./infrastructure/coatingAdhesiveAdapter", () => ({ CoatingAdapter: class { list() { return Promise.resolve([]); } } }));

it("requires a reason and reviews the stock change before submitting", async () => {
  const user = userEvent.setup(); mocks.rpc.mockResolvedValue({ error: null });
  render(<I18nProvider><StockCorrectionPage /></I18nProvider>);
  await user.selectOptions(await screen.findByLabelText("Product and stock group"), "g");
  await user.type(screen.getByLabelText("Corrected count"), "3");
  await user.selectOptions(screen.getByLabelText("Reason"), "other");
  await user.click(screen.getByRole("button", { name: "Review correction" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Other requires a note");
  await user.type(screen.getByLabelText("Note"), "Synthetic count");
  await user.click(screen.getByRole("button", { name: "Review correction" }));
  expect(screen.getByText("Stock change: -8000 m")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Confirm correction" }));
  expect(mocks.rpc).toHaveBeenCalledWith("correct_inventory", expect.objectContaining({ product_id: "p", stock_group_id: "g", expected_count: 5, corrected_count: 3, reason_code: "other", reason_note: "Synthetic count" }));
});
