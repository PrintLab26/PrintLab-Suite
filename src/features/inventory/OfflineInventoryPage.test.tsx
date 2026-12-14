import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { OfflineInventoryPage } from "./OfflineInventoryPage";
import type { OfflineMovement, OfflineSnapshot } from "./offlineStore";

const fixture = vi.hoisted(() => ({
  snapshot: { userId:"user",sessionId:"session",username:"tester",deviceId:"device",capturedAt:"2026-11-30T00:00:00Z",products:[{id:"product",name:"Synthetic",kind:"substrate",location:"TEST",width:330,weight:null,version:2}],groups:[{id:"group",productId:"product",length:4000,count:1,version:4}],orders:[],qr:[{productId:"product",receiveId:"receive",pickId:"pick"}] },
  queue: [] as OfflineMovement[],
  session: {user:{id:"user"},access_token:`a.${btoa(JSON.stringify({session_id:"session"}))}.b`},
}));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({getSupabaseBrowserClient:() => ({auth:{getSession:() => Promise.resolve({data:{session:fixture.session}})}})}));
vi.mock("./offlineStore", () => ({
  loadOfflineSnapshot:() => Promise.resolve(fixture.snapshot as OfflineSnapshot),
  saveOfflineSnapshot:vi.fn(),
  listOfflineMovements:() => Promise.resolve([...fixture.queue]),
  addOfflineMovement:(item:OfflineMovement) => {fixture.queue.push(item);return Promise.resolve(item.operationId);},
}));
afterEach(() => {Object.defineProperty(navigator,"onLine",{configurable:true,value:true});fixture.queue.length=0;});
it("queues an offline pick with session and last-known stock without confirming shared stock", async () => {
  Object.defineProperty(navigator,"onLine",{configurable:true,value:false});
  const user=userEvent.setup();
  render(<I18nProvider><OfflineInventoryPage /></I18nProvider>);
  await user.selectOptions(await screen.findByLabelText("Product"),"product");
  await user.selectOptions(screen.getByLabelText("Action"),"pick");
  await user.selectOptions(screen.getByLabelText("Roll length"),"group");
  await user.click(screen.getByRole("button",{name:"Review pending movement"}));
  expect(screen.getAllByText("Pending sync — not yet confirmed").length).toBeGreaterThan(0);
  expect(fixture.queue).toHaveLength(0);
  await user.click(screen.getByRole("button",{name:"Save pending movement"}));
  await waitFor(() => {expect(fixture.queue).toHaveLength(1);});
  expect(fixture.queue[0]).toMatchObject({userId:"user",sessionId:"session",deviceId:"device",productId:"product",groupId:"group",groupVersion:4,lastKnownCount:1,count:1,length:4000,status:"pending"});
  expect(screen.getByText(/Synthetic · pick · 1 × 4000 m/)).toBeInTheDocument();
});
it("refuses to save a reviewed movement if the named session changes", async () => {
  Object.defineProperty(navigator,"onLine",{configurable:true,value:false});
  const user=userEvent.setup();
  render(<I18nProvider><OfflineInventoryPage /></I18nProvider>);
  await user.selectOptions(await screen.findByLabelText("Product"),"product");
  await user.selectOptions(screen.getByLabelText("Action"),"pick");
  await user.selectOptions(screen.getByLabelText("Roll length"),"group");
  await user.click(screen.getByRole("button",{name:"Review pending movement"}));
  const previous = fixture.session;
  fixture.session = {user:{id:"different"},access_token:previous.access_token};
  await user.click(screen.getByRole("button",{name:"Save pending movement"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("could not be saved");
  expect(fixture.queue).toHaveLength(0);
  fixture.session = previous;
});
it("shows the same user's pending movement from an earlier session", async () => {
  Object.defineProperty(navigator,"onLine",{configurable:true,value:false});
  fixture.queue.push({operationId:"old",userId:"user",sessionId:"old-session",deviceId:"device",capturedAt:"2026-11-30T00:00:00Z",action:"pick",productId:"product",productName:"Synthetic",productKind:"substrate",productVersion:2,groupId:"group",groupVersion:4,lastKnownCount:1,count:1,length:4000,weight:null,orderId:null,orderRemaining:null,orderLength:null,qrId:null,status:"pending"});
  render(<I18nProvider><OfflineInventoryPage /></I18nProvider>);
  expect(await screen.findByText(/Synthetic · pick · 1 × 4000 m/)).toBeInTheDocument();
});
