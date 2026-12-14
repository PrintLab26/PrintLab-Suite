import { fireEvent,render,screen,waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach,expect,it,vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { CriticalIncidentSummary } from "./CriticalIncidentSummary";
const mock=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../../shared/api/supabaseBrowserClient",()=>({getSupabaseBrowserClient:()=>({rpc:mock.rpc})}));
afterEach(()=>{mock.rpc.mockReset();Object.defineProperty(navigator,"onLine",{configurable:true,value:true});});
const show=()=>render(<MemoryRouter><I18nProvider><CriticalIncidentSummary /></I18nProvider></MemoryRouter>);
it("shows a protected count, refreshes on return and warns offline",async()=>{
  mock.rpc.mockImplementation((name:string)=>Promise.resolve(name==="get_my_access_context"?{data:[{permission_codes:["technical.integrations"],assurance_level:"aal2"}],error:null}:{data:2,error:null}));
  show();expect(await screen.findByText(/Open critical incidents: 2/)).toBeInTheDocument();
  fireEvent.focus(window);await waitFor(()=> { expect(mock.rpc.mock.calls.filter(([name])=>name==="open_technical_incident_count")).toHaveLength(2); });
  Object.defineProperty(navigator,"onLine",{configurable:true,value:false});fireEvent(window,new Event("offline"));
  expect(screen.getByRole("alert")).toHaveTextContent("status unavailable");
  expect(screen.queryByText(/Open critical incidents: 2/)).not.toBeInTheDocument();
});
it("does not reveal a count without permission or MFA",async()=>{
  mock.rpc.mockResolvedValue({data:[{permission_codes:[],assurance_level:"aal2"}],error:null});show();
  await waitFor(()=> { expect(mock.rpc).toHaveBeenCalled(); });expect(mock.rpc).not.toHaveBeenCalledWith("open_technical_incident_count");
  expect(screen.queryByLabelText("Critical incident status")).not.toBeInTheDocument();
});
