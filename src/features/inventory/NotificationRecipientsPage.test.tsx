import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { MemoryRouter } from "react-router-dom";
import { NotificationRecipientsPage } from "./NotificationRecipientsPage";

const mocks=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../../shared/api/supabaseBrowserClient",()=>({getSupabaseBrowserClient:()=>({rpc:mocks.rpc})}));

it("reviews a recipient and independently selected events before saving",async()=>{
  mocks.rpc.mockImplementation((name:string)=>Promise.resolve(name === "list_inventory_recipients" ? {data:[],error:null} : {data:"synthetic",error:null}));
  const user=userEvent.setup();render(<MemoryRouter><I18nProvider><NotificationRecipientsPage /></I18nProvider></MemoryRouter>);
  await user.type(screen.getByLabelText("Email address"),"test@example.invalid");
  await user.click(screen.getByLabelText("Low stock"));
  await user.click(screen.getByLabelText("Receipt variance"));
  await user.click(screen.getByRole("button",{name:"Review recipient"}));
  expect(mocks.rpc).not.toHaveBeenCalledWith("manage_inventory_recipient",expect.anything());
  await user.click(screen.getByRole("button",{name:"Confirm"}));
  await waitFor(()=>{expect(mocks.rpc.mock.calls.some((call:unknown[])=>call[0] === "manage_inventory_recipient")).toBe(true);});
  const calls=mocks.rpc.mock.calls as [string,{p_request:{email:string;lowStock:boolean;receiptVariance:boolean;deliveryReminder:boolean}}][];
  const request=calls.find(call=>call[0] === "manage_inventory_recipient")?.[1].p_request;
  expect(request).toMatchObject({email:"test@example.invalid",lowStock:true,receiptVariance:true,deliveryReminder:false});
});
it("opens an existing recipient in a dialog and cancels without saving",async()=>{
  mocks.rpc.mockReset();
  mocks.rpc.mockResolvedValue({data:[{id:"test",email:"synthetic@example.invalid",enabled:true,low_stock:false,delivery_reminder:false,overdue_digest:false,receipt_variance:false,version:1}],error:null});
  const user=userEvent.setup();render(<MemoryRouter><I18nProvider><NotificationRecipientsPage /></I18nProvider></MemoryRouter>);
  await screen.findByText(/synthetic@example.invalid/);
  await user.click(screen.getByRole("button",{name:"Edit"}));
  expect(screen.getByRole("dialog",{name:"Edit recipient"})).toBeInTheDocument();
  expect(screen.getByLabelText("Email address")).toHaveValue("synthetic@example.invalid");
  await user.click(screen.getByRole("button",{name:"Cancel"}));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(mocks.rpc).not.toHaveBeenCalledWith("manage_inventory_recipient",expect.anything());
});
