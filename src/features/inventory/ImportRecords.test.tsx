import { fireEvent,render,screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect,it,vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { ImportRecords } from "./ImportRecords";
const mock=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../../shared/api/supabaseBrowserClient",()=>({getSupabaseBrowserClient:()=>({rpc:mock.rpc,auth:{onAuthStateChange:()=>({data:{subscription:{unsubscribe:vi.fn()}}})}})}));
it("requires a reason and explicit review before withdrawal and clears evidence offline",async()=>{
  mock.rpc.mockImplementation((name:string)=>Promise.resolve(name==="list_inventory_imports"?{data:[{id:"test-id",approved_at:"today",withdrawn_at:null,summary:{}}],error:null}:name==="read_inventory_import"?{data:{file_base64:"QQ==",mapping:{},validation:{},reconciliation:{},summary:{},withdrawal_reason:null},error:null}:{data:true,error:null}));
  const user=userEvent.setup();render(<I18nProvider><ImportRecords /></I18nProvider>);
  await user.click(screen.getByRole("button",{name:"Load import records"}));
  await user.click(await screen.findByRole("button",{name:"Review evidence"}));
  expect(screen.getByRole("button",{name:"Review withdrawal"})).toBeDisabled();
  await user.type(screen.getByLabelText("Withdrawal reason"),"Synthetic correction");
  await user.click(screen.getByRole("button",{name:"Review withdrawal"}));
  expect(mock.rpc).not.toHaveBeenCalledWith("withdraw_inventory_import",expect.anything());
  fireEvent(window,new Event("offline"));
  expect(screen.queryByText("test-id")).not.toBeInTheDocument();
});
