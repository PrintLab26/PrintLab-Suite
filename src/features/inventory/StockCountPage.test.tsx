import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { StockCountPage } from "./StockCountPage";
const mocks=vi.hoisted(() => ({rpc:vi.fn()}));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({getSupabaseBrowserClient:() => ({rpc:mocks.rpc})}));
vi.mock("./infrastructure/supabaseInventoryAdapter", () => ({SupabaseInventoryAdapter:class {listSubstrateProducts(){return Promise.resolve([{id:"p",displayName:"Test",widthMm:330,stockGroups:[{id:"g",metresPerRoll:4000,fullRollCount:5}]}]);}}}));
vi.mock("./infrastructure/coatingAdhesiveAdapter", () => ({CoatingAdapter:class {list(){return Promise.resolve([{id:"c",displayName:"Coating",kilogramsPerContainer:5,fullContainerCount:4}]);}}}));
it("reviews changed and unchanged counts before confirming the scope",async () => {
  const user=userEvent.setup(); mocks.rpc.mockResolvedValue({error:null});
  render(<I18nProvider><StockCountPage /></I18nProvider>);
  await user.type(await screen.findByLabelText("Physical count · Test · 330 mm · 4000 m"),"3");
  await user.type(screen.getByLabelText("Physical count · Coating · 5 kg"),"4");
  await user.click(screen.getByRole("button",{name:"Review count"}));
  expect(screen.getByText("Test · 330 mm · 4000 m: 5 → 3 (-2) · -8000 m")).toBeInTheDocument();
  expect(screen.getByText("Coating · 5 kg: 4 → 4 (0) · 0 kg")).toBeInTheDocument();
  await user.click(screen.getByRole("button",{name:"Confirm count"}));
  expect(mocks.rpc).toHaveBeenCalledWith("confirm_inventory_count",expect.objectContaining({count_entries:[{product_id:"p",stock_group_id:"g",expected_count:5,actual_count:3},{product_id:"c",stock_group_id:null,expected_count:4,actual_count:4}]}));
});
it("clears a rejected stale count and asks for a fresh review", async () => {
  const user=userEvent.setup(); mocks.rpc.mockResolvedValue({error:{code:"P0001",message:"PRINTLAB_STALE_STOCK"}});
  render(<I18nProvider><StockCountPage /></I18nProvider>);
  await user.type(await screen.findByLabelText("Physical count · Test · 330 mm · 4000 m"),"3");
  await user.click(screen.getByRole("button",{name:"Review count"}));
  await user.click(screen.getByRole("button",{name:"Confirm count"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("Stock changed during the count");
  expect(screen.getByRole("button",{name:"Review count"})).toBeInTheDocument();
});
