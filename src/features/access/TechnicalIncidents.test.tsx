import { render,screen,waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect,it,vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { TechnicalIncidents } from "./TechnicalIncidents";
const mock=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../../shared/api/supabaseBrowserClient",()=>({getSupabaseBrowserClient:()=>({rpc:mock.rpc})}));
it("requires a review confirmation before resolving an incident",async()=>{
  mock.rpc.mockImplementation((name:string,args:{p_resolved?:boolean})=>Promise.resolve(name==="technical_incident_page"?{data:args.p_resolved ? [] : [{id:"incident",environment:"development",error_code:"STOCK_INTEGRITY_RISK",first_at:"first",last_at:"last",first_reference:"one",last_reference:"two",repeat_count:2,resolved_at:null}],error:null}:{data:true,error:null}));
  const user=userEvent.setup();render(<I18nProvider><TechnicalIncidents /></I18nProvider>);
  await user.click(await screen.findByRole("button",{name:"Review resolution"}));
  expect(screen.getByRole("button",{name:"Confirm resolution"})).toBeDisabled();
  await user.click(screen.getByLabelText("I confirmed resolution"));
  await user.click(screen.getByRole("button",{name:"Confirm resolution"}));
  expect(mock.rpc).toHaveBeenCalledWith("resolve_technical_incident",{p_id:"incident",p_reason:"confirmed_by_review"});
});
it("pages through open incidents without mixing in resolved records",async()=>{
  const rows=Array.from({length:50},(_,i)=>({id:String(i),environment:"development",error_code:`OPEN_${String(i)}`,first_at:"first",last_at:"last",first_reference:"one",last_reference:"two",repeat_count:1,resolved_at:null}));
  mock.rpc.mockImplementation((name:string,args:{p_resolved:boolean;p_offset:number})=>Promise.resolve({data:name === "technical_incident_page" ? args.p_resolved ? [] : args.p_offset===0 ? rows : [{...rows[0],id:"older",error_code:"OLDER_OPEN"}] : true,error:null}));
  const user=userEvent.setup();render(<I18nProvider><TechnicalIncidents /></I18nProvider>);
  await screen.findByText(/OPEN_0/);await user.click(screen.getByRole("button",{name:"Next open incidents"}));
  expect(await screen.findByText(/OLDER_OPEN/)).toBeInTheDocument();
  await waitFor(()=> { expect(mock.rpc).toHaveBeenCalledWith("technical_incident_page",{p_resolved:false,p_offset:50,p_limit:50}); });
});
