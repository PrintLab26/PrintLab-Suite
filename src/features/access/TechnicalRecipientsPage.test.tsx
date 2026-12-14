import { render,screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect,it,vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { TechnicalRecipientsPage } from "./TechnicalRecipientsPage";
const mock=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../../shared/api/supabaseBrowserClient",()=>({getSupabaseBrowserClient:()=>({rpc:mock.rpc})}));
it("reviews a separate recipient before saving",async()=>{
  mock.rpc.mockResolvedValue({data:[],error:null});
  const user=userEvent.setup();render(<I18nProvider><TechnicalRecipientsPage /></I18nProvider>);
  await user.type(screen.getByLabelText("Email address"),"synthetic@example.invalid");
  await user.click(screen.getByRole("button",{name:"Review recipient"}));
  expect(mock.rpc).not.toHaveBeenCalledWith("manage_technical_recipient",expect.anything());
  await user.click(screen.getByRole("button",{name:"Confirm"}));
  expect(JSON.stringify(mock.rpc.mock.calls)).toContain('"email":"synthetic@example.invalid","enabled":true');
});
it("keeps an uncertain edited recipient available for retry",async()=>{
  mock.rpc.mockReset();
  mock.rpc.mockImplementation((name:string)=>Promise.resolve(name==="list_technical_recipients" ? {data:[{id:"test",email:"synthetic@example.invalid",enabled:true,version:1}],error:null} : {data:null,error:{message:"uncertain"}}));
  const user=userEvent.setup();render(<I18nProvider><TechnicalRecipientsPage /></I18nProvider>);
  await screen.findByText(/synthetic@example.invalid/);
  await user.click(screen.getByRole("button",{name:"Edit"}));
  expect(screen.getByRole("dialog",{name:"Edit recipient"})).toBeInTheDocument();
  await user.click(screen.getByRole("button",{name:"Review recipient"}));
  await user.click(screen.getByRole("button",{name:"Confirm"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("result is uncertain");
  expect(screen.getByRole("button",{name:"Confirm"})).toBeInTheDocument();
  expect(screen.queryByRole("button",{name:"Back"})).not.toBeInTheDocument();
});
