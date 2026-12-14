export type DashboardProduct={id:string;name:string;kind:"substrate"|"coating_adhesive";threshold:number;width:number|null;stock:number|null;changedAt:string};
export type DashboardOrder={id:string;productId:string;productName?:string;width?:number|null;count:number;received:number;expected:string;orderDate:string};
export type DashboardVariance={id:number;productId:string;productName?:string;width?:number|null;occurredAt:string;orderedCount:number;actualCount:number;orderedLength:number|null;actualLength:number|null};
export type DashboardActivity={id:number;occurred_at:string;action:string;product_id:string;actor:string};
export type DashboardSnapshot={serverTime:string;products:DashboardProduct[];orders:DashboardOrder[];variances:DashboardVariance[];activity:DashboardActivity[]};
export type Attention={key:string;priority:"urgent"|"attention"|"handled";kind:"stock"|"order"|"variance";product:DashboardProduct|undefined;order?:DashboardOrder;variance?:DashboardVariance;age:string};
export function copenhagenDate(date:string):string {
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Copenhagen",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(date));
  const value=(type:string)=>parts.find(p=>p.type===type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}
export function attentionItems(snapshot:DashboardSnapshot):Attention[] {
  const today=copenhagenDate(snapshot.serverTime);const items:Attention[]=[];
  for(const product of snapshot.products) {
    if(product.stock===null || product.stock>product.threshold) continue;
    const active=snapshot.orders.filter(order=>order.productId===product.id).sort((a,b)=>a.expected.localeCompare(b.expected))[0];
    const priority=product.stock===0 || !active || active.expected<today ? "urgent" : "handled";
    items.push({key:`stock:${product.id}`,priority,kind:"stock",product,order:active,age:product.changedAt});
  }
  for(const order of snapshot.orders) {
    if(order.expected>today) continue;
    items.push({key:`order:${order.id}`,priority:order.expected<today ? "urgent" : "attention",kind:"order",product:snapshot.products.find(p=>p.id===order.productId),order,age:order.expected});
  }
  for(const variance of snapshot.variances) items.push({key:`variance:${String(variance.id)}`,priority:"attention",kind:"variance",product:snapshot.products.find(p=>p.id===variance.productId),variance,age:variance.occurredAt});
  const ranks={urgent:0,attention:1,handled:2};
  return items.sort((a,b)=>{
    const aOverdue=a.kind === "order" && !!a.order && a.order.expected<today;
    const bOverdue=b.kind === "order" && !!b.order && b.order.expected<today;
    return ranks[a.priority]-ranks[b.priority] || (aOverdue && !bOverdue ? -1 : bOverdue && !aOverdue ? 1 : a.age.localeCompare(b.age)) || a.key.localeCompare(b.key);
  });
}
