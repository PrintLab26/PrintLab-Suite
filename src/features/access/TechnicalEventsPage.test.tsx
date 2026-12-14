import { render,screen,waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect,it,vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { MemoryRouter } from "react-router-dom";
import { TechnicalEventsPage } from "./TechnicalEventsPage";
const mock=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../../shared/api/supabaseBrowserClient",()=>({getSupabaseBrowserClient:()=>({rpc:mock.rpc})}));
it("filters the protected event view and does not render diagnostic payloads",async()=>{
  mock.rpc.mockImplementation((name:string)=>Promise.resolve({data:name === "technical_incident_page" ? [] : [{reference_id:"11111111-1111-4111-8111-111111111111",occurred_at:"2026-12-01T10:00:00Z",environment:"development",build_version:"slice-3r-5",module_name:"access",operation_name:"provider_cleanup",severity:"critical",error_code:"RECOVERY_PROVIDER_CLEANUP_FAILED",result_code:"failed",safe_context:{password:"do-not-show"}}],error:null}));
  const user=userEvent.setup();render(<MemoryRouter><I18nProvider><TechnicalEventsPage /></I18nProvider></MemoryRouter>);
  await screen.findByText("RECOVERY_PROVIDER_CLEANUP_FAILED");
  expect(screen.queryByText("do-not-show")).not.toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText("Severity"),"critical");
  await user.click(screen.getByRole("button",{name:"Search"}));
  await waitFor(()=>{expect(mock.rpc).toHaveBeenLastCalledWith("read_technical_events",{p_mode:"view",p_severity:"critical",p_environment:null,p_code:null,p_reference:null,p_offset:0,p_limit:100,p_export_id:null});});
});
