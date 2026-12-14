import { useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { ProtectedAccessGate } from "../access/ProtectedAccessGate";
import { HermaCamera } from "./HermaCamera";
import { HermaAdoptionReview } from "./HermaAdoptionReview";
import { HermaNewProductForm, HermaNewProductSummary } from "./HermaNewProductForm";
import { createHermaCapture, createHermaNewWidthCapture } from "./hermaDraft";
import { prepareHermaOffline } from "./hermaOfflinePrepare";
import { addHermaDraft, listHermaDrafts, loadHermaSnapshot, type HermaBatchCapture, type HermaNewProduct, type HermaOfflineDraft, type HermaOfflineSnapshot } from "./hermaOfflineStore";
import { cancelHermaDraft, syncHermaDraft } from "./hermaOfflineSync";
import { hermaCacheNeedsReview, resolveHermaProduct } from "./hermaReceipt";
import { offlineSessionId } from "./offlineSync";

type RowInput = { metres: string; count: string; orderedCount: string };
const emptyRow = (): RowInput => ({ metres: "", count: "", orderedCount: "" });

export function HermaReceivePage() {
  const { language } = useI18n();
  const text = (en: string, da: string) => language === "da" ? da : en;
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [snapshot, setSnapshot] = useState<HermaOfflineSnapshot | null>(null);
  const [userId, setUserId] = useState("");
  const [drafts, setDrafts] = useState<HermaOfflineDraft[]>([]);
  const [code, setCode] = useState(""); const [widthKind, setWidthKind] = useState<"standard" | "other">("standard");
  const [width, setWidth] = useState(""); const [orderId, setOrderId] = useState("");
  const [rows, setRows] = useState<RowInput[]>([emptyRow()]); const [reason, setReason] = useState("");
  const [pending, setPending] = useState<HermaBatchCapture | null>(null);
  const [newProduct, setNewProduct] = useState<HermaNewProduct | null>(null); const [editingProduct, setEditingProduct] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [cancelResult, setCancelResult] = useState<"synced" | "cancelled" | "">("");
  const [reviewOthers, setReviewOthers] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signOutNotice, setSignOutNotice] = useState("");
  const [now, setNow] = useState(0); const [online, setOnline] = useState(navigator.onLine);
  const refreshGeneration = useRef(0);

  async function refresh() {
    const generation = ++refreshGeneration.current;
    const { data } = await client.auth.getSession();
    if (generation !== refreshGeneration.current) return;
    if (!data.session) { setUserId(""); setSnapshot(null); setDrafts([]); setPending(null); setReviewOthers(false); return; }
    const user = data.session.user.id; const session = offlineSessionId(data.session.access_token);
    const [saved, allDrafts] = await Promise.all([loadHermaSnapshot(user, session), listHermaDrafts()]);
    if (generation !== refreshGeneration.current) return;
    setUserId(user); setSnapshot(saved ?? null); setDrafts(allDrafts);
  }
  useEffect(() => {
    let authTimer: ReturnType<typeof setTimeout> | null = null;
    void Promise.resolve().then(refresh).catch(() => { setError("load"); });
    const { data: subscription } = client.auth.onAuthStateChange((event) => {
      refreshGeneration.current += 1;
      if (event !== "TOKEN_REFRESHED") {
        setUserId(""); setDrafts([]); setSnapshot(null); setPending(null); setNewProduct(null); setEditingProduct(false); setReviewOthers(false); setCancelResult("");
      }
      if (authTimer !== null) clearTimeout(authTimer);
      authTimer = setTimeout(() => { void refresh().catch(() => { setError("load"); }); }, 0);
    });
    const updateStatus = () => { setNow(Date.now()); setOnline(navigator.onLine); };
    const queueChanged = () => { void refresh().catch(() => { setError("load"); }); };
    updateStatus(); window.addEventListener("online", updateStatus); window.addEventListener("offline", updateStatus); window.addEventListener("focus", updateStatus); window.addEventListener("printlab-herma-queue-changed", queueChanged);
    return () => { refreshGeneration.current += 1; if (authTimer !== null) clearTimeout(authTimer); subscription.subscription.unsubscribe(); window.removeEventListener("online", updateStatus); window.removeEventListener("offline", updateStatus); window.removeEventListener("focus", updateStatus); window.removeEventListener("printlab-herma-queue-changed", queueChanged); };
  }, [client]); // eslint-disable-line react-hooks/exhaustive-deps

  const selection = snapshot ? resolveHermaProduct(code, snapshot.mappings, widthKind === "standard" ? { kind: "standard" } : { kind: "other", widthMm: Number(width) }) : null;
  const standard = snapshot ? resolveHermaProduct(code, snapshot.mappings, { kind: "standard" }) : null;
  const template = standard?.status === "found" ? snapshot?.products?.find(p => p.id === standard.product.productId)?.template : undefined;
  const product = selection?.status === "found" ? snapshot?.products?.find(p => p.id === selection.product.productId) : undefined;
  const orders = snapshot?.orders?.filter(o => o.productId === product?.id) ?? [];
  const selectedOrder = orders.find(o => o.id === orderId);
  const ownDrafts = drafts.filter(d => d.capture.userId === userId);
  const otherDrafts = drafts.filter(d => d.status !== "synced" && d.status !== "cancelled" && (d.capture.userId !== userId || d.status === "review"));
  async function signOut() {
    setBusy(true); setError("");
    let remoteUnconfirmed: boolean;
    try {
      try { const result = await client.auth.signOut({ scope: "local" }); remoteUnconfirmed = !!result.error; }
      catch { remoteUnconfirmed = true; }
      const { data, error: sessionError } = await client.auth.getSession();
      if (sessionError || data.session) { setError("signout"); return; }
      setConfirmSignOut(false); setCode(""); setWidthKind("standard"); setWidth(""); setOrderId(""); setRows([emptyRow()]); setReason("");
      setNewProduct(null); setEditingProduct(false);
      await refresh();
      setSignOutNotice(remoteUnconfirmed ? "unconfirmed" : "signedout");
    } catch { setError("signout"); } finally { setBusy(false); }
  }
  function updateRow(index: number, field: keyof RowInput, value: string) {
    setRows(current => current.map((row, i) => i === index ? { ...row, [field]: value } : row));
  }
  async function prepare() {
    setBusy(true); setError("");
    try { await prepareHermaOffline(); await refresh(); } catch { setError("prepare"); } finally { setBusy(false); }
  }
  function review() {
    if (!snapshot) { setError("prepare"); return; }
    try {
      const input = { draftId: crypto.randomUUID(), capturedAt: new Date().toISOString(), barcode: code, width: widthKind === "standard" ? { kind: "standard" as const } : { kind: "other" as const, widthMm: Number(width) }, orderId: orderId || null, varianceReason: reason,
        rows: rows.map(row => ({ metres: Number(row.metres), count: Number(row.count), orderedCount: orderId ? Number(row.orderedCount) : 0 })) };
      setPending(newProduct ? createHermaNewWidthCapture(snapshot, input, newProduct) : createHermaCapture(snapshot, input));
      setError("");
    } catch { setError("details"); }
  }
  async function save() {
    if (!pending || busy) return;
    setBusy(true); setError("");
    try {
      await addHermaDraft({ capture: pending, status: "pending" });
      setPending(null); setRows([emptyRow()]); setNewProduct(null); setEditingProduct(false);
      if (navigator.onLine) { try { const result = await syncHermaDraft(pending.draftId); if (result.status !== "synced") setError("sync"); } catch { setError("sync"); } }
      await refresh();
    } catch { setError("save"); } finally { setBusy(false); }
  }
  async function sync(id: string, adoption?: string) {
    setBusy(true); setError("");
    try { const result = await syncHermaDraft(id, adoption); if (result.status !== "synced") setError("sync"); await refresh(); }
    catch { setError("sync"); } finally { setBusy(false); }
  }
  async function cancel(id: string, reason: string) {
    setBusy(true); setError(""); setCancelResult("");
    try { const result = await cancelHermaDraft(id, reason); if (result.status === "synced" || result.status === "cancelled") setCancelResult(result.status); await refresh(); }
    catch { setError("sync"); } finally { setBusy(false); }
  }
  const total = pending?.rows.reduce((sum, row) => sum + row.count, 0) ?? 0;
  const totalMetres = pending?.rows.reduce((sum, row) => sum + row.count * row.metres, 0) ?? 0;
  return <section className="inventory-page herma-receive-page">
    <h2>{text("HERMA Receive", "HERMA-modtagelse")}</h2>
    {userId ? <button type="button" disabled={busy} onClick={() => { setSignOutNotice(""); setConfirmSignOut(true); }}>{text("Sign out", "Log ud")}</button> : null}
    {userId && confirmSignOut ? <div role="alertdialog" aria-labelledby="herma-signout-title" aria-describedby="herma-signout-description">
      <h3 id="herma-signout-title">{text("Sign out on this device?", "Log ud på denne enhed?")}</h3>
      <p id="herma-signout-description">{text("Saved HERMA drafts stay on this device for protected review. An unfinished, unsaved receipt will be lost.", "Gemte HERMA-kladder bliver på enheden til beskyttet gennemgang. En ufærdig, ikke-gemt modtagelse går tabt.")}</p>
      <button type="button" disabled={busy} onClick={() => { void signOut(); }}>{text("Sign out on this device", "Log ud på denne enhed")}</button>
      <button type="button" disabled={busy} onClick={() => { setConfirmSignOut(false); }}>{text("Stay signed in", "Forbliv logget ind")}</button>
    </div> : null}
    {signOutNotice ? <p role="status">{signOutNotice === "unconfirmed" ? text("Signed out on this device. Server sign-out could not be confirmed. Saved drafts remain on this device.", "Logget ud på denne enhed. Udlogning på serveren kunne ikke bekræftes. Gemte kladder bliver på enheden.") : text("Signed out on this device. Saved drafts remain on this device.", "Logget ud på denne enhed. Gemte kladder bliver på enheden.")}</p> : null}
    <p><a href="#/inventory/herma-receive/settings">{text("Manage HERMA mappings", "Administrer HERMA-tilknytninger")}</a></p>
    <p>{text("A scan does not change stock. Offline drafts are stored unencrypted on this device and may be lost if browser data is cleared.", "En scanning ændrer ikke lageret. Offlinekladder gemmes ukrypteret på enheden og kan gå tabt, hvis browserdata slettes.")}</p>
    {error ? <p role="alert">{error === "signout" ? text("Sign-out could not be verified. Check your session before switching accounts.", "Udlogning kunne ikke bekræftes. Kontrollér din session før du skifter bruger.") : error === "sync" ? text("Synchronization could not be confirmed. The draft remains available for review or retry.", "Synkronisering kunne ikke bekræftes. Kladden kan gennemgås eller prøves igen.") : text("Check the details, sign in and prepare this device online.", "Kontrollér oplysningerne, log ind, og klargør enheden online.")}</p> : null}
    {cancelResult ? <p role="status">{cancelResult === "synced" ? text("The original receipt was already saved. Do not prepare it again.", "Den oprindelige modtagelse er allerede gemt. Opret den ikke igen.") : text("The old draft was cancelled. You may prepare a new receipt with current details.", "Den gamle kladde er annulleret. Du kan oprette en ny modtagelse med aktuelle oplysninger.")}</p> : null}
    {!userId ? <p>{text("Sign in before preparing a receipt.", "Log ind før du klargør en modtagelse.")}</p> : <>
      <button className="herma-primary-action" type="button" disabled={busy || !online} onClick={() => { void prepare(); }}>{text("Prepare HERMA offline", "Klargør HERMA offline")}</button>
      {snapshot ? <>
        <p>{text("Prepared", "Klargjort")}: {snapshot.preparedAt}{hermaCacheNeedsReview(snapshot.preparedAt, now) ? ` · ${text("Older than seven days: online review required.", "Ældre end syv dage: online gennemgang kræves.")}` : ""}</p>
        {!pending ? <div className="substrate-form">
          <HermaCamera onCode={value => { setCode(value); setOrderId(""); setNewProduct(null); setEditingProduct(false); }} />
          <label><span>{text("HERMA product barcode", "HERMA-produktstregkode")}</span><input value={code} onChange={event => { setCode(event.target.value.trim()); setOrderId(""); setNewProduct(null); setEditingProduct(false); }} inputMode="numeric" autoComplete="off" /></label>
          <label><span>{text("Width", "Bredde")}</span><select value={widthKind} onChange={event => { setWidthKind(event.target.value === "other" ? "other" : "standard"); setOrderId(""); setNewProduct(null); setEditingProduct(false); }}><option value="standard">{text("Standard", "Standard")}</option><option value="other">{text("Other", "Anden")}</option></select></label>
          {widthKind === "other" ? <label><span>{text("Width (mm)", "Bredde (mm)")}</span><input type="number" min="1" step="1" value={width} onChange={event => { setWidth(event.target.value); setOrderId(""); setNewProduct(null); setEditingProduct(false); }} /></label> : null}
          {code && !product && selection?.status !== "missing-width" ? <p>{text("Barcode or product not available in the prepared data.", "Stregkode eller produkt findes ikke i de klargjorte data.")}</p> : null}
          {selection?.status === "missing-width" && !newProduct && !editingProduct ? <><p>{text("This width needs a new product. Preparation is allowed offline; protected online confirmation creates it together with the receipt.", "Denne bredde kræver et nyt produkt. Klargøring kan ske offline; beskyttet onlinebekræftelse opretter det sammen med modtagelsen.")}</p>{template ? <button type="button" onClick={() => { setEditingProduct(true); }}>{text("Propose new product", "Foreslå nyt produkt")}</button> : <p>{text("Prepare this device online again to load product details.", "Klargør enheden online igen for at indlæse produktoplysninger.")}</p>}</> : null}
          {editingProduct && template ? <HermaNewProductForm template={newProduct ?? template} widthMm={Number(width)} onUse={value => { setNewProduct(value); setEditingProduct(false); }} onCancel={() => { setEditingProduct(false); }} /> : null}
          {!editingProduct && (product || newProduct) ? <><p>{product?.name ?? newProduct?.displayName} · {product?.widthMm ?? Number(width)} mm</p>
            {newProduct ? <><p>{text("A new product is proposed; an existing order cannot be linked until it exists.", "Et nyt produkt er foreslået; en eksisterende ordre kan ikke tilknyttes før det findes.")}</p><button type="button" onClick={() => { setEditingProduct(true); }}>{text("Edit proposed product", "Rediger foreslået produkt")}</button></> : <label><span>{text("Order (optional)", "Ordre (valgfri)")}</span><select value={orderId} onChange={event => { setOrderId(event.target.value); }}><option value="">{text("No order", "Ingen ordre")}</option>{orders.map(o => <option key={o.id} value={o.id}>{o.reference} · {o.remaining} × {o.length} m</option>)}</select></label>}
            {rows.map((row, index) => <fieldset key={index}><legend>{text("Roll group", "Rullegruppe")} {index + 1}</legend>
              <label><span>{text("Metres per roll", "Meter pr. rulle")}</span><input type="number" min="1" step="1" value={row.metres} onChange={event => { updateRow(index, "metres", event.target.value); }} /></label>
              <label><span>{text("Rolls received", "Modtagne ruller")}</span><input type="number" min="1" step="1" value={row.count} onChange={event => { updateRow(index, "count", event.target.value); }} /></label>
              {selectedOrder ? <label><span>{text("Rolls allocated to order", "Ruller tildelt ordren")}</span><input type="number" min="0" step="1" value={row.orderedCount} onChange={event => { updateRow(index, "orderedCount", event.target.value); }} /></label> : null}
              {rows.length > 1 ? <button type="button" onClick={() => { setRows(current => current.filter((_, i) => i !== index)); }}>{text("Remove group", "Fjern gruppe")}</button> : null}
            </fieldset>)}
            <button type="button" onClick={() => { setRows(current => [...current, emptyRow()]); }}>{text("Add roll length", "Tilføj rullelængde")}</button>
            {selectedOrder ? <><p>{text("Remaining order", "Resterende ordre")}: {selectedOrder.remaining} × {selectedOrder.length} m</p><label><span>{text("Reason for excess rolls", "Årsag til ekstra ruller")}</span><input value={reason} onChange={event => { setReason(event.target.value); }} /></label></> : null}
            <button className="herma-primary-action" type="button" disabled={busy} onClick={review}>{text("Review batch", "Gennemse samlet modtagelse")}</button>
          </> : null}
        </div> : <div className="substrate-form"><h3>{text("Review receipt", "Gennemse modtagelse")}</h3>
          <p>{pending.newProduct?.displayName ?? product?.name} · {pending.widthMm} mm</p>{pending.newProduct ? <HermaNewProductSummary product={pending.newProduct} /> : null}<ul>{pending.rows.map((row, i) => <li key={i}>{row.count} × {row.metres} m · {text("order", "ordre")}: {row.orderedCount}</li>)}</ul>
          <p>{total} {text("rolls", "ruller")} · {totalMetres} m</p>{pending.varianceReason ? <p>{pending.varianceReason}</p> : null}
          <p>{text("Saving offline creates a pending draft, not stock.", "Offline gemmes en afventende kladde, ikke lager.")}</p>
          <button className="herma-primary-action" type="button" disabled={busy} onClick={() => { void save(); }}>{text("Confirm batch", "Bekræft samlet modtagelse")}</button><button type="button" disabled={busy} onClick={() => { setPending(null); }}>{text("Back", "Tilbage")}</button>
        </div>}
      </> : <p>{text("Prepare this device online before scanning.", "Klargør enheden online før scanning.")}</p>}
      <h3>{text("Your HERMA drafts", "Dine HERMA-kladder")}</h3><ul>{ownDrafts.map(d => <li key={d.capture.draftId}>{d.capture.barcode} · {d.status}{d.reviewReason ? ` · ${d.reviewReason}` : ""}{d.status !== "synced" && d.status !== "cancelled" ? <button type="button" disabled={busy || !online} onClick={() => { void sync(d.capture.draftId); }}>{text("Sync or retry", "Synkronisér eller prøv igen")}</button> : null}</li>)}</ul>
      {otherDrafts.length ? <><p>{text("Another draft needs protected review.", "En anden kladde kræver beskyttet gennemgang.")}</p><button type="button" onClick={() => { setReviewOthers(true); }}>{text("Review other drafts", "Gennemse andre kladder")}</button></> : null}
      {reviewOthers && online ? <ProtectedAccessGate permissionCode="inventory.offline_review"><HermaAdoptionReview drafts={otherDrafts} busy={busy} onAdopt={(id, reason) => { void sync(id, reason); }} onCancel={(id, reason) => { void cancel(id, reason); }} /></ProtectedAccessGate> : null}
    </>}
  </section>;
}
