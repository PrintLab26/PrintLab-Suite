import { expect,it } from "vitest";
import { attentionItems,copenhagenDate,type DashboardSnapshot } from "./dashboardModel";

it("uses Copenhagen dates and applies approved urgency and order priorities",()=>{
  expect(copenhagenDate("2026-11-30T23:30:00Z")).toBe("2026-12-01");
  const data:DashboardSnapshot={serverTime:"2026-11-30T23:30:00Z",products:[{id:"low",name:"Low",kind:"substrate",threshold:2,width:330,stock:1,changedAt:"2026-11-30"},{id:"zero",name:"Zero",kind:"coating_adhesive",threshold:2,width:null,stock:0,changedAt:"2026-11-29"},{id:"unknown",name:"Unknown",kind:"substrate",threshold:2,width:330,stock:null,changedAt:"2026-11-29"}],orders:[{id:"o",productId:"low",count:3,received:1,expected:"2026-12-01",orderDate:"2026-11-20"}],variances:[],activity:[]};
  const items=attentionItems(data);
  expect(items.map(i=>[i.kind,i.priority])).toEqual([["stock","urgent"],["order","attention"],["stock","handled"]]);
  expect(items.some(i=>i.product?.id==="unknown")).toBe(false);
  expect(items.find(i=>i.priority==="handled")?.order?.id).toBe("o");
});
it("marks overdue orders urgent and includes unreviewed receipt variances",()=>{
  const data:DashboardSnapshot={serverTime:"2026-12-02T12:00:00Z",products:[],orders:[{id:"o",productId:"p",count:3,received:1,expected:"2026-12-01",orderDate:"2026-11-20"}],variances:[{id:2,productId:"p",occurredAt:"2026-12-02T10:00:00Z",orderedCount:3,actualCount:2,orderedLength:4000,actualLength:3000}],activity:[]};
  expect(attentionItems(data).map(i=>[i.kind,i.priority])).toEqual([["order","urgent"],["variance","attention"]]);
});
