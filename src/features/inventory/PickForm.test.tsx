import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { PickForm } from "./PickForm";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({ getSupabaseBrowserClient: () => ({ rpc: mocks.rpc }) }));

it("requires the actual length and submits one confirmed pick", async () => {
  const user = userEvent.setup();
  const complete = vi.fn();
  mocks.rpc.mockResolvedValue({ error: null });
  render(<I18nProvider><PickForm modal productId="p" name="Test · 330 mm" location="A" groups={[{ id: "a", metresPerRoll: 3000, fullRollCount: 2 }, { id: "b", metresPerRoll: 4000, fullRollCount: 1 }]} onClose={() => {}} onComplete={complete} /></I18nProvider>);
  expect(screen.getByRole("dialog", { name: "Pick · Test · 330 mm" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Review pick" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Select an available roll length");
  await user.selectOptions(screen.getByLabelText("Roll length taken"), "b");
  await user.click(screen.getByRole("button", { name: "Review pick" }));
  expect(screen.getByText("Stock decrease: 1 × 4000 m")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Confirm pick" }));
  expect(mocks.rpc).toHaveBeenCalledWith("pick_inventory", expect.objectContaining({ product_id: "p", stock_group_id: "b" }));
  expect(complete).toHaveBeenCalled();
});
