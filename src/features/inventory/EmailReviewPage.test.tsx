import { render,screen,waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect,it,vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { MemoryRouter } from "react-router-dom";
import { EmailReviewPage } from "./EmailReviewPage";
const mock=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../../shared/api/supabaseBrowserClient",()=>({getSupabaseBrowserClient:()=>({rpc:mock.rpc})}));
it("requires an explicit reason before approving a potentially duplicate resend",async()=>{
  mock.rpc.mockImplementation((name:string)=>Promise.resolve(name==="list_email_delivery_status"?{data:[{id:7,event_type:"synthetic",recipient_addresses:["test@example.invalid"],created_at:"2026-12-01",status:"needs_review",final_result_code:"uncertain"}],error:null}:{data:true,error:null}));
  const user=userEvent.setup();render(<MemoryRouter><I18nProvider><EmailReviewPage /></I18nProvider></MemoryRouter>);
  await user.click(await screen.findByRole("button",{name:"Review resend"}));
  expect(screen.getByText(/could create a duplicate/)).toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Approve resend"})).toBeDisabled();
  await user.type(screen.getByLabelText("Reason"),"TEST ONLY reviewed");
  await user.click(screen.getByRole("button",{name:"Approve resend"}));
  await waitFor(()=>{expect(mock.rpc).toHaveBeenCalledWith("review_uncertain_email",{p_id:7,p_reason:"TEST ONLY reviewed"});});
});
