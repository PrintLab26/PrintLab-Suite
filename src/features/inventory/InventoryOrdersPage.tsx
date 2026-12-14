import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ProtectedAccessGate } from "../access/ProtectedAccessGate";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { InventoryModal } from "../../shared/components/InventoryModal";
import { SupabaseInventoryAdapter, type SubstrateProduct } from "./infrastructure/supabaseInventoryAdapter";

type Order = { id:string; product_id:string; ordered_count:number; received_count:number; ordered_metres_per_roll:number|null; expected_delivery_date:string; order_date:string; best_before_date:string|null; supplier:string|null; supplier_reference:string|null; notes:string|null; is_closed:boolean; close_kind:string|null; close_reason:string|null; version:number };
type Event = { id:number; order_id:string; action:string; actor_user_id:string|null; occurred_at:string; before_values:Order|null; after_values:Order };
type Request = { operationId:string; orderId:string; action:string; productId:string|null; version:number|null; count:number|null; metres:number|null; orderDate:string; expectedDate:string; bestBefore:string; supplier:string; reference:string; notes:string; reason:string };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone:"Europe/Copenhagen", year:"numeric",month:"2-digit",day:"2-digit" }).format(new Date());
function orderState(order: Order, date: string): string {
  if (order.is_closed) return order.close_kind === "cancelled" ? "cancelled" : "closed";
  if (order.received_count >= order.ordered_count) return "received";
  if (order.expected_delivery_date < date) return "overdue";
  return order.received_count > 0 ? "partial" : "awaiting";
}
function historyDetails(order: Order): string {
  return `${String(order.ordered_count)} × ${String(order.ordered_metres_per_roll)} m; ${String(order.received_count)}; ${order.order_date}; ${order.expected_delivery_date}; ${order.best_before_date ?? "—"}; ${order.supplier ?? "—"}; ${order.supplier_reference ?? "—"}; ${order.notes ?? "—"}${order.close_reason ? `; ${order.close_reason}` : ""}`;
}
export function InventoryOrdersPage() {
  const {language}=useI18n(); const text=(en:string,da:string)=>language === "da" ? da : en;
  const [params]=useSearchParams();
  const client=useMemo(()=>getSupabaseBrowserClient(),[]);
  const [orders,setOrders]=useState<Order[]>([]); const [products,setProducts]=useState<readonly SubstrateProduct[]>([]);
  const [history,setHistory]=useState<Event[]>([]); const [error,setError]=useState(""); const [manage,setManage]=useState(()=>params.has("product"));
  const [edit,setEdit]=useState<Order|null>(null); const [product,setProduct]=useState(()=>params.get("product") ?? ""); const [count,setCount]=useState(""); const [metres,setMetres]=useState("");
  const [date,setDate]=useState(today); const [expected,setExpected]=useState(""); const [bestBefore,setBestBefore]=useState(""); const [supplier,setSupplier]=useState(""); const [reference,setReference]=useState(""); const [notes,setNotes]=useState(""); const [reason,setReason]=useState("");
  const [pending,setPending]=useState<Request|null>(()=>{try { const value=sessionStorage.getItem("printlab.order.pending"); return value ? JSON.parse(value) as Request : null; } catch { return null; }});
  const [busy,setBusy]=useState(false);
  async function load() {
    const [items, rows, events]=await Promise.all([new SupabaseInventoryAdapter(client).listSubstrateProducts(true),client.from("inventory_orders").select("*").order("order_date",{ascending:false}),client.from("inventory_order_history").select("*").order("id",{ascending:false})]);
    if (rows.error || events.error) throw new Error("load");
    setProducts(items); setOrders((rows.data as Order[]).filter(row=>row.ordered_metres_per_roll !== null)); setHistory(events.data as Event[]);
  }
  useEffect(()=>{void Promise.resolve().then(load).catch(()=>{setError("load");});},[]); // eslint-disable-line react-hooks/exhaustive-deps
  function reset() { setEdit(null);setProduct("");setCount("");setMetres("");setDate(today());setExpected("");setBestBefore("");setSupplier("");setReference("");setNotes("");setReason(""); }
  function beginEdit(row:Order) { setEdit(row);setProduct(row.product_id);setCount(String(row.ordered_count));setMetres(String(row.ordered_metres_per_roll));setDate(row.order_date);setExpected(row.expected_delivery_date);setBestBefore(row.best_before_date??"");setSupplier(row.supplier??"");setReference(row.supplier_reference??"");setNotes(row.notes??"");setReason("");setManage(true); }
  function prepare(action:string,row?:Order) {
    const qty=Number(count), length=Number(metres);
    if ((action === "create" || action === "edit") && (!product || !Number.isSafeInteger(qty) || qty<= (edit?.received_count ?? 0) || !Number.isSafeInteger(length) || length<=0 || !date || !expected)) {setError("invalid");return;}
    if ((action === "cancel" || action === "close_remainder") && !reason.trim()) {setError("reason");return;}
    setError(""); setPending({operationId:crypto.randomUUID(),orderId:row?.id??edit?.id??crypto.randomUUID(),action,productId:product || null,version:row?.version??edit?.version??null,count:action === "create" || action === "edit" ? qty : null,metres:action === "create" || action === "edit" ? length : null,orderDate:date,expectedDate:expected,bestBefore,supplier,reference,notes,reason:reason.trim()});
  }
  async function confirm() {
    if (!pending || busy) return; setBusy(true);setError("");
    try {
      sessionStorage.setItem("printlab.order.pending",JSON.stringify(pending));
      const {error:failure}=await client.rpc("manage_inventory_order",{p_request:pending});
      if (failure?.message === "PRINTLAB_STALE_ORDER") { sessionStorage.removeItem("printlab.order.pending");setPending(null);await load();setError("stale");return; }
      if (failure) throw failure;
      sessionStorage.removeItem("printlab.order.pending");setPending(null);reset();await load();
    } catch {setError("uncertain");} finally {setBusy(false);}
  }
  const labels:Record<string,[string,string]>={awaiting:["Awaiting delivery","Afventer levering"],partial:["Partially received","Delvist modtaget"],received:["Received","Modtaget"],overdue:["Overdue","Forsinket"],cancelled:["Cancelled","Annulleret"],closed:["Remainder closed","Rest lukket"]};
  const errorNotice = error ? <p role="alert">{error === "stale" ? text("The order changed. Review its current details before trying again.","Ordren er ændret. Gennemse de aktuelle oplysninger før du prøver igen.") : error === "reason" ? text("Enter a reason.","Angiv en årsag.") : error === "invalid" ? text("Check product, quantities and dates.","Kontrollér produkt, antal og datoer.") : error === "uncertain" ? text("The result is uncertain. Retry the same action.","Resultatet er usikkert. Prøv samme handling igen.") : text("Orders could not be loaded.","Ordrer kunne ikke indlæses.")}</p> : null;
  const orderForm = !pending ? <><label><span>{text("Substrate","Substrat")}</span><select disabled={!!edit} value={product} onChange={e=>{setProduct(e.target.value);}}><option value="">{text("Select","Vælg")}</option>{products.filter(p=>!p.archived || p.id===product).map(p=><option key={p.id} value={p.id}>{p.displayName} · {p.widthMm} mm</option>)}</select></label>
      <label><span>{text("Rolls ordered","Bestilte ruller")}</span><input type="number" min="1" step="1" value={count} onChange={e=>{setCount(e.target.value);}} /></label>
      <label><span>{text("Metres per roll","Meter pr. rulle")}</span><input type="number" min="1" step="1" value={metres} onChange={e=>{setMetres(e.target.value);}} /></label><p>{text("Ordered metres","Bestilte meter")}: {Number(count)*Number(metres)}</p>
      <label><span>{text("Order date","Ordredato")}</span><input type="date" value={date} onChange={e=>{setDate(e.target.value);}} /></label><label><span>{text("Expected delivery","Forventet levering")}</span><input type="date" value={expected} onChange={e=>{setExpected(e.target.value);}} /></label>
      <label><span>{text("Supplier best-before date (optional)","Leverandørens bedst før-dato (valgfri)")}</span><input type="date" value={bestBefore} onChange={e=>{setBestBefore(e.target.value);}} /></label>
      <label><span>{text("Supplier","Leverandør")}</span><input value={supplier} onChange={e=>{setSupplier(e.target.value);}} /></label><label><span>{text("Supplier reference","Leverandørreference")}</span><input value={reference} onChange={e=>{setReference(e.target.value);}} /></label><label><span>{text("Notes","Noter")}</span><textarea value={notes} onChange={e=>{setNotes(e.target.value);}} /></label>
      <button type="button" onClick={()=>{prepare(edit?"edit":"create");}}>{text("Review order","Gennemse ordre")}</button>{edit ? <button type="button" onClick={reset}>{text("New order","Ny ordre")}</button> : null}</> : <><p>{text("Confirm order action","Bekræft ordrehandling")}: {pending.action}</p><p>{orders.find(o=>o.id===pending.orderId)?.supplier_reference ?? products.find(p=>p.id===pending.productId)?.displayName ?? pending.orderId}</p>{pending.count !== null ? <p>{pending.count} × {pending.metres} m · {pending.orderDate} · {pending.expectedDate} · {pending.supplier || "—"} · {pending.reference || "—"} · {pending.notes || "—"}</p> : <p>{text("Reason","Årsag")}: {pending.reason}</p>}<button type="button" disabled={busy} onClick={()=>{void confirm();}}>{text("Confirm","Bekræft")}</button>{!sessionStorage.getItem("printlab.order.pending") ? <button type="button" onClick={()=>{setPending(null);}}>{text("Back","Tilbage")}</button> : null}</>;
  return <section className="inventory-page"><h2>{text("Purchase orders","Indkøbsordrer")}</h2><p>{text("Record orders placed with the supplier. Stock changes only when a receipt is confirmed.","Registrér ordrer afgivet til leverandøren. Lageret ændres først ved bekræftet modtagelse.")}</p>
    {params.has("order") ? <Link to="/inventory/orders">{text("Show all orders","Vis alle ordrer")}</Link> : null}
    {!edit ? errorNotice : null}
    <button type="button" onClick={()=>{setManage(!manage);}}>{text("Manage orders","Administrér ordrer")}</button>
    <Link to="/inventory/notification-recipients">{text("Notification recipients","Notifikationsmodtagere")}</Link>
    <Link to="/inventory/substrates">{text("Receive stock on the substrate page","Modtag lager på substratesiden")}</Link>
    {manage ? <ProtectedAccessGate permissionCode="inventory.orders_manage"><section className="substrate-form action-panel"><h3>{edit ? text("Edit order","Redigér ordre") : text("Register order","Registrér ordre")}</h3>
      {edit ? <InventoryModal title={text("Edit order","Redigér ordre")} busy={busy || !!sessionStorage.getItem("printlab.order.pending")} onClose={()=>{setPending(null);reset();setError("");}}><div className="substrate-form"><h3>{text("Edit order","Redigér ordre")}</h3>{errorNotice}{orderForm}{!pending ? <button type="button" disabled={busy} onClick={()=>{reset();setError("");}}>{text("Cancel","Annullér")}</button> : null}</div></InventoryModal> : orderForm}
      <h3>{text("Close an open order","Luk en åben ordre")}</h3><label><span>{text("Reason","Årsag")}</span><input value={reason} onChange={e=>{setReason(e.target.value);}} /></label>
      {orders.filter(o=>!o.is_closed && o.received_count<o.ordered_count).map(o=><div key={o.id}>{products.find(p=>p.id===o.product_id)?.displayName??o.product_id} · {o.supplier_reference??o.id} <button type="button" disabled={!!pending} onClick={()=>{beginEdit(o);}}>{text("Edit","Redigér")}</button> <button type="button" disabled={!!pending} onClick={()=>{prepare(o.received_count ? "close_remainder":"cancel",o);}}>{o.received_count ? text("Close remainder","Luk rest") : text("Cancel order","Annullér ordre")}</button></div>)}
    </section></ProtectedAccessGate> : null}
    {orders.filter(o=>!params.get("order") || o.id===params.get("order")).map(o=>{const state=orderState(o,today()), label=labels[state] ?? ["Awaiting delivery","Afventer levering"], item=products.find(p=>p.id===o.product_id);return <article key={o.id} className="substrate-card"><h3>{item ? `${item.displayName} · ${String(item.widthMm)} mm` : o.product_id} · {o.supplier_reference??o.id}</h3><p>{text(label[0],label[1])} · {text("Expected","Forventet")}: {o.expected_delivery_date}</p><p>{text("Ordered","Bestilt")}: {o.ordered_count} × {o.ordered_metres_per_roll} m = {o.ordered_count*(o.ordered_metres_per_roll ?? 0)} m · {text("Received","Modtaget")}: {o.received_count} · {text("Remaining","Resterende")}: {Math.max(0,o.ordered_count-o.received_count)}</p>{o.close_reason ? <p>{text("Reason","Årsag")}: {o.close_reason}</p> : null}<details><summary>{text("Order history","Ordrehistorik")}</summary><ul>{history.filter(h=>h.order_id===o.id).map(h=><li key={h.id}>{h.occurred_at} · {h.actor_user_id??"—"} · {h.action} · {h.before_values ? `${historyDetails(h.before_values)} → ` : ""}{historyDetails(h.after_values)}</li>)}</ul></details></article>;})}
  </section>;
}
