import { act,fireEvent,render,screen,waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect,it,vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { FoundationPage } from "./FoundationPage";

const mock=vi.hoisted(()=>({rpc:vi.fn(),session:vi.fn()}));
vi.mock("../../shared/api/supabaseBrowserClient",()=>({getSupabaseBrowserClient:()=>({rpc:mock.rpc,auth:{getSession:mock.session}})}));
vi.mock("../access/CriticalIncidentSummary",()=>({CriticalIncidentSummary:()=>null}));
const empty={serverTime:"2026-12-01T10:00:00Z",products:[],orders:[],variances:[],activity:[]};
it("keeps the last snapshot but removes the all-clear when refresh fails",async()=>{
  mock.session.mockResolvedValue({data:{session:{user:{id:"synthetic"}}}});
  mock.rpc.mockResolvedValueOnce({data:empty,error:null}).mockResolvedValue({data:null,error:{message:"offline"}});
  const user=userEvent.setup();render(<MemoryRouter><I18nProvider><FoundationPage /></I18nProvider></MemoryRouter>);
  expect(await screen.findByText("No items require attention")).toBeInTheDocument();
  await user.click(screen.getByRole("button",{name:"Refresh"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("out of date");
  expect(screen.queryByText("No items require attention")).not.toBeInTheDocument();
  expect(screen.getByText(/Last successful update/)).toBeInTheDocument();
});
it("refreshes when the user returns to the app",async()=>{
  mock.session.mockResolvedValue({data:{session:{user:{id:"synthetic"}}}});mock.rpc.mockReset().mockResolvedValue({data:empty,error:null});
  render(<MemoryRouter><I18nProvider><FoundationPage /></I18nProvider></MemoryRouter>);
  await screen.findByText("No items require attention");fireEvent.focus(window);
  await waitFor(()=>{expect(mock.rpc).toHaveBeenCalledTimes(2);});
});
it("filters the visible attention cards by their exact counter",async()=>{
  mock.session.mockResolvedValue({data:{session:{user:{id:"synthetic"}}}});mock.rpc.mockReset().mockResolvedValue({data:{...empty,products:[{id:"p",name:"Synthetic",kind:"substrate",threshold:2,width:330,stock:1,changedAt:"2026-12-01T10:00:00Z"}],orders:[{id:"o",productId:"p",count:2,received:0,expected:"2026-12-01",orderDate:"2026-11-30"}]},error:null});
  const user=userEvent.setup();render(<MemoryRouter><I18nProvider><FoundationPage /></I18nProvider></MemoryRouter>);
  await screen.findByRole("button",{name:"Needs attention: 1"});
  expect(screen.getByRole("button",{name:"Being handled: 1"})).toBeInTheDocument();
  await user.click(screen.getByRole("button",{name:"Needs attention: 1"}));
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.getByText(/Due today/)).toBeInTheDocument();
});
it("refreshes after 60 seconds while visible",async()=>{
  mock.session.mockResolvedValue({data:{session:{user:{id:"synthetic"}}}});mock.rpc.mockReset().mockResolvedValue({data:empty,error:null});
  vi.useFakeTimers();
  try {render(<MemoryRouter><I18nProvider><FoundationPage /></I18nProvider></MemoryRouter>);await act(async()=>{await Promise.resolve();});await act(async()=>{vi.advanceTimersByTime(60000);await Promise.resolve();});expect(mock.rpc).toHaveBeenCalledTimes(2);} finally {vi.useRealTimers();}
});
