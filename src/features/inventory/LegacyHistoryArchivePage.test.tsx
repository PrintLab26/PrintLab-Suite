import { fireEvent,render,screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect,it,vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { LegacyHistoryArchivePage } from "./LegacyHistoryArchivePage";
const mock=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../../shared/api/supabaseBrowserClient",()=>({getSupabaseBrowserClient:()=>({rpc:mock.rpc,auth:{onAuthStateChange:()=>({data:{subscription:{unsubscribe:vi.fn()}}})}})}));
it("requires an export date and explicit confirmation before storing the original file",async()=>{
  mock.rpc.mockImplementation((_name:string,args:{p_id:string})=>Promise.resolve({data:args.p_id,error:null}));
  const user=userEvent.setup();render(<I18nProvider><LegacyHistoryArchivePage /></I18nProvider>);
  const file=new File(["A"],"TEST.csv",{type:"text/csv"});Object.defineProperty(file,"arrayBuffer",{value:()=>Promise.resolve(new Uint8Array([65]).buffer)});
  await user.upload(screen.getByLabelText("History CSV file"),file);
  expect(screen.getByRole("button",{name:"Review archive"})).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Source export date"),{target:{value:"2026-01-02"}});
  await user.click(screen.getByRole("button",{name:"Review archive"}));
  expect(mock.rpc).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button",{name:"Confirm archive"}));
  expect(await screen.findByRole("status")).toHaveTextContent("Archive saved.");
  expect(JSON.stringify(mock.rpc.mock.calls)).toContain('"p_filename":"TEST.csv"');
});
it("clears the in-memory file when connectivity is lost",async()=>{
  const user=userEvent.setup();render(<I18nProvider><LegacyHistoryArchivePage /></I18nProvider>);
  await user.upload(screen.getByLabelText("History CSV file"),new File(["A"],"TEST.csv",{type:"text/csv"}));
  expect(screen.getByText("TEST.csv")).toBeInTheDocument();
  fireEvent(window,new Event("offline"));
  expect(screen.queryByText("TEST.csv")).not.toBeInTheDocument();
});
