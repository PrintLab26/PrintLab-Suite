import { useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { SupabaseInventoryAdapter } from "./infrastructure/supabaseInventoryAdapter";
import { CoatingAdapter } from "./infrastructure/coatingAdhesiveAdapter";
import { addOfflineMovement, listOfflineMovements, loadOfflineSnapshot, saveOfflineSnapshot, updateOfflineMovement, type OfflineMovement, type OfflineSnapshot } from "./offlineStore";
import { offlineSessionId as sessionId, offlineReviewReason, syncOfflineQueue } from "./offlineSync";
import { ProtectedAccessGate } from "../access/ProtectedAccessGate";
import { OfflineReview } from "./OfflineReview";

export function OfflineInventoryPage() {
  const { language } = useI18n(); const text = (en: string, da: string) => language === "da" ? da : en;
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [snapshot, setSnapshot] = useState<OfflineSnapshot | null>(null);
  const [queue, setQueue] = useState<OfflineMovement[]>([]);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const syncing = useRef(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [signOutReview, setSignOutReview] = useState(false);
  const [selected, setSelected] = useState(""); const [action, setAction] = useState<"receive" | "pick">("receive");
  const [groupId, setGroupId] = useState(""); const [orderId, setOrderId] = useState(""); const [count, setCount] = useState(""); const [length, setLength] = useState("");
  const [scanValue, setScanValue] = useState(""); const [qrId, setQrId] = useState<string | null>(null);
  const [review, setReview] = useState<OfflineMovement | null>(null);
  const product = snapshot?.products.find(item => item.id === selected);
  const groups = snapshot?.groups.filter(item => item.productId === selected) ?? [];
  const orders = snapshot?.orders.filter(item => item.productId === selected && item.remaining > 0) ?? [];
  const reviewOrder = orders.find(item => item.id === review?.orderId);
  async function refresh() {
    const saved = await loadOfflineSnapshot();
    const { data } = await client.auth.getSession();
    if (!saved || !data.session || data.session.user.id !== saved.userId || sessionId(data.session.access_token) !== saved.sessionId) { setSnapshot(null); setQueue([]); return; }
    setSnapshot(saved); setQueue((await listOfflineMovements()).filter(item => item.userId === saved.userId));
  }
  useEffect(() => { void Promise.resolve().then(refresh).catch(() => { setError("load"); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const update = () => { setOnline(navigator.onLine); };
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  useEffect(() => {
    const update = () => { void refresh().catch(() => { setError("load"); }); };
    window.addEventListener("printlab-offline-queue-changed", update);
    return () => { window.removeEventListener("printlab-offline-queue-changed", update); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function sync() {
    if (syncing.current || !navigator.onLine) return;
    syncing.current = true; setBusy(true); setError("");
    try {
      await syncOfflineQueue();
      await refresh();
    } catch { setError("sync"); } finally { syncing.current = false; setBusy(false); }
  }
  useEffect(() => { if (online) void Promise.resolve().then(sync); }, [online]); // eslint-disable-line react-hooks/exhaustive-deps
  async function retry(item: OfflineMovement) {
    await updateOfflineMovement({ ...item, syncStatus: undefined, syncReason: undefined });
    await sync();
  }
  async function signOut() {
    setBusy(true); setError("");
    try {
      const { error: failure } = await client.auth.signOut({ scope: "local" });
      if (failure) throw failure;
      setSignOutReview(false); await refresh();
    } catch { setError("load"); } finally { setBusy(false); }
  }
  async function prepareOffline() {
    setBusy(true); setError("");
    try {
      if (!navigator.onLine) throw new Error("offline");
      const { data: session } = await client.auth.getSession();
      const context = await client.rpc("get_my_access_context") as { data: { username: string; session_reference: string }[] | null; error: unknown };
      if (!session.session || context.error || !context.data?.[0] || context.data[0].session_reference !== sessionId(session.session.access_token)) throw new Error("session");
      const [substrates, coatings, stockGroups, coatingStock, orderRows, qrRows] = await Promise.all([
        new SupabaseInventoryAdapter(client).listSubstrateProducts(), new CoatingAdapter(client).list(false),
        client.from("substrate_stock_groups").select("id,product_id,metres_per_roll,full_roll_count,version"),
        client.from("coating_adhesive_stock").select("product_id,full_container_count,version"),
        client.from("inventory_orders").select("id,product_id,ordered_count,received_count,ordered_metres_per_roll,supplier_reference").eq("is_closed", false),
        client.from("material_qr_pairs").select("product_id,receive_id,pick_id").is("retired_at", null),
      ]);
      if (stockGroups.error || coatingStock.error || orderRows.error || qrRows.error) throw new Error("load");
      const old = await loadOfflineSnapshot();
      const data: OfflineSnapshot = {
        userId: session.session.user.id, sessionId: context.data[0].session_reference, username: context.data[0].username, deviceId: old?.deviceId ?? crypto.randomUUID(), capturedAt: new Date().toISOString(),
        products: [...substrates.map(p => ({ id:p.id,name:p.displayName,kind:"substrate" as const,location:p.storageLocation,width:p.widthMm,weight:null,version:p.version })), ...coatings.map(p => ({ id:p.id,name:p.displayName,kind:"coating_adhesive" as const,location:p.location,width:null,weight:p.kilogramsPerContainer,version:p.version }))],
        groups: [...(stockGroups.data as {id:string;product_id:string;metres_per_roll:number;full_roll_count:number;version:number|string}[]).map(g => ({id:g.id,productId:g.product_id,length:g.metres_per_roll,count:g.full_roll_count,version:Number(g.version)})), ...(coatingStock.data as {product_id:string;full_container_count:number;version:number|string}[]).map(g => ({id:g.product_id,productId:g.product_id,length:null,count:g.full_container_count,version:Number(g.version)}))],
        orders: (orderRows.data as {id:string;product_id:string;ordered_count:number;received_count:number;ordered_metres_per_roll:number|null;supplier_reference:string|null}[]).map(o => ({id:o.id,productId:o.product_id,remaining:o.ordered_count-o.received_count,orderedCount:o.ordered_count,length:o.ordered_metres_per_roll,reference:o.supplier_reference ?? o.id})),
        qr: (qrRows.data as {product_id:string;receive_id:string;pick_id:string}[]).map(q => ({productId:q.product_id,receiveId:q.receive_id,pickId:q.pick_id})),
      };
      await saveOfflineSnapshot(data); await refresh();
    } catch { setError("load"); } finally { setBusy(false); }
  }
  function prepareMovement() {
    if (!snapshot || !product || navigator.onLine) { setError("invalid"); return; }
    const group = groups.find(item => item.id === groupId);
    const order = action === "receive" ? orders.find(item => item.id === orderId) : undefined;
    const quantity = action === "pick" ? 1 : Number(count);
    const metres = product.kind === "substrate" ? (action === "pick" ? group?.length : Number(length)) : null;
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || (product.kind === "substrate" && (!Number.isSafeInteger(metres) || !metres || metres <= 0 || (action === "pick" && (!group || group.count < 1)) || (action === "receive" && !order && !groups.some(g => g.length === metres)))) || (product.kind === "coating_adhesive" && (!groups[0] || (action === "pick" && groups[0].count < 1)))) { setError("invalid"); return; }
    const current = product.kind === "substrate" ? (action === "pick" ? group : groups.find(g => g.length === metres)) : groups[0];
    setError(""); setReview({operationId:crypto.randomUUID(),userId:snapshot.userId,sessionId:snapshot.sessionId,deviceId:snapshot.deviceId,capturedAt:new Date().toISOString(),action,productId:product.id,productName:product.name,productKind:product.kind,productVersion:product.version,groupId:product.kind === "substrate" ? current?.id ?? null : null,groupVersion:current?.version ?? null,lastKnownCount:current?.count ?? null,count:quantity,length:metres ?? null,weight:product.weight,orderId:order?.id ?? null,orderRemaining:order?.remaining ?? null,orderLength:order?.length ?? null,qrId,status:"pending"});
  }
  function openCode() {
    const prefix = "printlab-material:v1:";
    const value = scanValue.trim(); const id = value.startsWith(prefix) ? value.slice(prefix.length) : "";
    const match = snapshot?.qr.find(q => q.receiveId === id || q.pickId === id);
    if (!match) { setError("invalid"); return; }
    setError(""); setSelected(match.productId); setAction(match.receiveId === id ? "receive" : "pick");
    setGroupId(""); setOrderId(""); setLength(""); setQrId(id);
  }
  async function save() {
    if (!review || busy || navigator.onLine) return;
    setBusy(true);
    try {
      const { data } = await client.auth.getSession();
      if (!data.session || data.session.user.id !== review.userId || sessionId(data.session.access_token) !== review.sessionId) throw new Error("session");
      await addOfflineMovement(review); setReview(null); await refresh();
    }
    catch { setError("load"); } finally { setBusy(false); }
  }
  return <section className="inventory-page">
    <h2>{text("Offline movements","Offline lagerbevægelser")}</h2>
    <p>{text("Pending sync — not yet confirmed. Cached stock may be out of date; shared stock does not change here.","Afventer synkronisering — endnu ikke bekræftet. Cachet lager kan være forældet; det fælles lager ændres ikke her.")}</p>
    {error ? <p role="alert">{error === "invalid" ? text("Check the details and use this form while offline.","Kontrollér oplysningerne og brug formularen offline.") : error === "sync" ? text("Synchronization could not be confirmed. The movement remains pending; retry when connected.","Synkronisering kunne ikke bekræftes. Bevægelsen afventer; prøv igen ved forbindelse.") : text("Offline data could not be saved or loaded.","Offline data kunne ikke gemmes eller indlæses.")}</p> : null}
    <button type="button" disabled={busy || !online} onClick={() => {void prepareOffline();}}>{text("Prepare this device while online","Klargør denne enhed online")}</button>
    <button type="button" disabled={busy || !online} onClick={() => {void sync();}}>{text("Sync now","Synkronisér nu")}</button>
    {snapshot ? <button type="button" disabled={busy} onClick={() => { if (queue.some(item => item.syncStatus !== "synced" && item.syncStatus !== "cancelled")) setSignOutReview(true); else void signOut(); }}>{text("Sign out", "Log ud")}</button> : null}
    {signOutReview ? <div role="alertdialog" aria-label={text("Pending movements before sign out", "Afventende bevægelser før log ud")}><p>{text("Some movements are not synchronized. They will remain on this device and may require protected review after sign out.", "Nogle bevægelser er ikke synkroniseret. De forbliver på denne enhed og kan kræve beskyttet gennemgang efter log ud.")}</p><button type="button" disabled={busy} onClick={() => {void signOut();}}>{text("Leave pending and sign out", "Lad afvente og log ud")}</button><button type="button" disabled={busy} onClick={() => {setSignOutReview(false);}}>{text("Back", "Tilbage")}</button></div> : null}
    <button type="button" disabled={!online} onClick={() => {setReviewOpen(!reviewOpen);}}>{text("Protected conflict review","Beskyttet konfliktgennemgang")}</button>
    {reviewOpen && online ? <ProtectedAccessGate permissionCode="inventory.offline_review"><OfflineReview /></ProtectedAccessGate> : null}
    {snapshot ? <>
      <p>{text("Prepared for","Klargjort til")}: {snapshot.username} · {snapshot.capturedAt}</p>
      {online ? <p>{text("Disconnect to capture offline movements.","Afbryd forbindelsen for at registrere offline.")}</p> : null}
      {!review ? <div className="substrate-form">
        <label><span>{text("Scanner input","Scannerinput")}</span><input value={scanValue} onChange={e => {setScanValue(e.target.value);}} /></label><button type="button" disabled={online} onClick={openCode}>{text("Open cached code","Åbn cachet kode")}</button>
        <label><span>{text("Product","Produkt")}</span><select value={selected} onChange={e => {setSelected(e.target.value);setGroupId("");setOrderId("");setLength("");setQrId(null);}}><option value="">{text("Select","Vælg")}</option>{snapshot.products.map(item => <option key={item.id} value={item.id}>{item.name}{item.width ? ` · ${String(item.width)} mm` : ""}</option>)}</select></label>
        <label><span>{text("Action","Handling")}</span><select value={action} onChange={e => {setAction(e.target.value === "pick" ? "pick" : "receive");setOrderId("");setQrId(null);}}><option value="receive">{text("Receive","Modtag")}</option><option value="pick">{text("Pick","Pluk")}</option></select></label>
        {product?.kind === "substrate" && action === "pick" ? <label><span>{text("Roll length","Rullelængde")}</span><select value={groupId} onChange={e => {setGroupId(e.target.value);}}><option value="">{text("Select","Vælg")}</option>{groups.filter(g => g.count > 0).map(g => <option key={g.id} value={g.id}>{g.length} m · {g.count}</option>)}</select></label> : null}
        {action === "receive" ? <><label><span>{text("Pending order (optional)","Ventende ordre (valgfri)")}</span><select value={orderId} onChange={e => {setOrderId(e.target.value);const order=orders.find(o => o.id === e.target.value);if(order?.length) setLength(String(order.length));}}><option value="">{text("No order","Ingen ordre")}</option>{orders.map(o => <option key={o.id} value={o.id}>{o.reference} · {o.remaining}</option>)}</select></label><label><span>{text("Actual full items","Faktisk antal hele enheder")}</span><input type="number" min="1" step="1" value={count} onChange={e => {setCount(e.target.value);}} /></label>{product?.kind === "substrate" ? <label><span>{text("Actual metres per roll","Faktisk meter pr. rulle")}</span><input type="number" min="1" step="1" value={length} onChange={e => {setLength(e.target.value);}} /></label> : null}</> : null}
        <button type="button" disabled={online} onClick={prepareMovement}>{text("Review pending movement","Gennemse afventende bevægelse")}</button>
      </div> : <div className="substrate-form"><h3>{review.productName} · {review.action}</h3><p>{text("Location","Placering")}: {product?.location}</p><p>{review.count} × {review.length !== null ? `${String(review.length)} m` : `${String(review.weight)} kg`}</p><p>{text("Proposed stock change","Foreslået lagerændring")}: {review.action === "pick" ? "−" : "+"}{review.count} · {review.action === "pick" ? "−" : "+"}{review.count * (review.length ?? review.weight ?? 0)} {review.length !== null ? "m" : "kg"}</p>{reviewOrder ? <p>{text("Order remaining in cached data","Resterende ordre i cachet data")}: {reviewOrder.remaining}{reviewOrder.length !== null ? ` × ${String(reviewOrder.length)} m` : ""}. {review.count !== reviewOrder.remaining || review.length !== reviewOrder.length ? text("Receipt differs from order.","Modtagelsen afviger fra ordren.") : text("Receipt matches order.","Modtagelsen svarer til ordren.")}</p> : null}<p>{text("Pending sync — not yet confirmed","Afventer synkronisering — endnu ikke bekræftet")}</p><button type="button" disabled={busy || online} onClick={() => {void save();}}>{text("Save pending movement","Gem afventende bevægelse")}</button><button type="button" onClick={() => {setReview(null);}}>{text("Back","Tilbage")}</button></div>}
      <h3>{text("Offline movements","Offline lagerbevægelser")} ({queue.length})</h3><ul>{queue.map(item => <li key={item.operationId}>{item.productName} · {item.action} · {item.count} × {item.length !== null ? `${String(item.length)} m` : `${String(item.weight)} kg`} · {item.syncStatus === "synced" ? text("Synced", "Synkroniseret") : item.syncStatus === "cancelled" ? text("Cancelled", "Annulleret") : item.sessionId !== snapshot.sessionId ? text("Needs protected review: different session", "Kræver beskyttet gennemgang: anden session") : item.syncStatus === "review" ? text("Needs review", "Kræver gennemgang") : text("Pending sync — not yet confirmed","Afventer synkronisering — endnu ikke bekræftet")}{item.syncReason ? ` · ${offlineReviewReason(item.syncReason, language === "da")}` : ""}{item.syncStatus === "review" && item.sessionId === snapshot.sessionId ? <button type="button" disabled={busy || !online} onClick={() => {void retry(item);}}>{text("Retry", "Prøv igen")}</button> : null}</li>)}</ul>
    </> : <p>{text("Sign in and prepare this device online first.","Log ind og klargør først denne enhed online.")}</p>}
  </section>;
}
