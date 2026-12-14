import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { InventoryOrdersPage } from "./InventoryOrdersPage";

const mocks=vi.hoisted(()=>({rpc:vi.fn(),products:vi.fn(),rows:vi.fn<(name:string)=>unknown[]>()}));
vi.mock("../access/ProtectedAccessGate",()=>({ProtectedAccessGate:({children}:{children:React.ReactNode})=>children}));
vi.mock("../../shared/api/supabaseBrowserClient",()=>({getSupabaseBrowserClient:()=>({rpc:mocks.rpc,from:(name:string)=>({select:()=>({order:()=>Promise.resolve({data:mocks.rows(name),error:null})})})})}));
vi.mock("./infrastructure/supabaseInventoryAdapter",()=>({SupabaseInventoryAdapter:class {listSubstrateProducts=mocks.products;}}));

it("shows order status and requires confirmation before creating an order",async()=>{
  mocks.products.mockResolvedValue([{id:"product",displayName:"Synthetic",widthMm:330,archived:false}]);
  mocks.rows.mockImplementation((name:string)=>name === "inventory_orders" ? [{id:"order",product_id:"product",ordered_count:4,received_count:1,ordered_metres_per_roll:4000,expected_delivery_date:"2099-01-01",order_date:"2026-11-30",is_closed:false,version:1}] : []);
  mocks.rpc.mockResolvedValue({error:null});
  const user=userEvent.setup();render(<MemoryRouter><I18nProvider><InventoryOrdersPage /></I18nProvider></MemoryRouter>);
  expect(await screen.findByText(/Partially received/)).toBeInTheDocument();
  await user.click(screen.getByRole("button",{name:"Manage orders"}));
  await user.selectOptions(screen.getByLabelText("Substrate"),"product");
  await user.type(screen.getByLabelText("Rolls ordered"),"2");
  await user.type(screen.getByLabelText("Metres per roll"),"4000");
  await user.type(screen.getByLabelText("Expected delivery"),"2099-01-02");
  expect(screen.getByText("Ordered metres: 8000")).toBeInTheDocument();
  await user.click(screen.getByRole("button",{name:"Review order"}));
  expect(mocks.rpc).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button",{name:"Confirm"}));
  await waitFor(()=>{expect(mocks.rpc).toHaveBeenCalled();});
  const calls=mocks.rpc.mock.calls as [string,{p_request:{action:string;count:number;metres:number;productId:string}}][];
  expect(calls[0]?.[0]).toBe("manage_inventory_order");
  expect(calls[0]?.[1].p_request).toMatchObject({action:"create",count:2,metres:4000,productId:"product"});
});

it("requires a reason before closing an undelivered remainder",async()=>{
  mocks.products.mockResolvedValue([{id:"product",displayName:"Synthetic",widthMm:330,archived:false}]);
  mocks.rows.mockImplementation((name:string)=>name === "inventory_orders" ? [{id:"order",product_id:"product",ordered_count:4,received_count:1,ordered_metres_per_roll:4000,expected_delivery_date:"2099-01-01",order_date:"2026-11-30",is_closed:false,version:1}] : []);
  mocks.rpc.mockClear();
  const user=userEvent.setup();render(<MemoryRouter><I18nProvider><InventoryOrdersPage /></I18nProvider></MemoryRouter>);
  await screen.findByText(/Partially received/); await user.click(screen.getByRole("button",{name:"Manage orders"}));
  await user.click(screen.getByRole("button",{name:"Edit"}));
  expect(screen.getByRole("dialog",{name:"Edit order"})).toBeInTheDocument();
  await user.click(screen.getByRole("button",{name:"Cancel"}));
  await user.click(screen.getByRole("button",{name:"Close remainder"}));
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a reason");expect(mocks.rpc).not.toHaveBeenCalled();
});
it("keeps an uncertain order edit open for retry",async()=>{
  sessionStorage.removeItem("printlab.order.pending");
  mocks.products.mockResolvedValue([{id:"product",displayName:"Synthetic",widthMm:330,archived:false}]);
  mocks.rows.mockImplementation((name:string)=>name === "inventory_orders" ? [{id:"order",product_id:"product",ordered_count:4,received_count:1,ordered_metres_per_roll:4000,expected_delivery_date:"2099-01-01",order_date:"2026-11-30",is_closed:false,version:1}] : []);
  mocks.rpc.mockResolvedValue({error:{message:"uncertain"}});
  const user=userEvent.setup();render(<MemoryRouter><I18nProvider><InventoryOrdersPage /></I18nProvider></MemoryRouter>);
  await screen.findByText(/Partially received/); await user.click(screen.getByRole("button",{name:"Manage orders"}));
  await user.click(screen.getByRole("button",{name:"Edit"}));
  await user.click(screen.getByRole("button",{name:"Review order"}));
  await user.click(screen.getByRole("button",{name:"Confirm"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("result is uncertain");
  expect(screen.getByRole("dialog",{name:"Edit order"})).toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Confirm"})).toBeInTheDocument();
  expect(screen.queryByRole("button",{name:"Back"})).not.toBeInTheDocument();
  sessionStorage.removeItem("printlab.order.pending");
});
