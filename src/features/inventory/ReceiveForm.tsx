import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { InventoryModal } from "../../shared/components/InventoryModal";

type Order = { id: string; ordered_count: number; received_count: number; ordered_metres_per_roll: number | null; expected_delivery_date: string; supplier_reference: string | null };
type Receipt = { operation: string; count: number; metres: number | null; order: Order | null };
export function ReceiveForm({ productId, name, location, kind, weight, stockLengths = [], qrId, modal = false, returnFocus, onClose, onComplete }: {
  productId: string; name: string; location: string; kind: "substrate" | "coating_adhesive"; weight?: number;
  qrId?: string;
  modal?: boolean;
  returnFocus?: HTMLElement | null;
  stockLengths?: readonly number[];
  onClose: () => void; onComplete: () => void;
}) {
  const { language } = useI18n();
  const text = (en: string, da: string) => language === "da" ? da : en;
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selected, setSelected] = useState("");
  const [count, setCount] = useState("");
  const [metres, setMetres] = useState("");
  const storageKey = `printlab.receive.${productId}${qrId ? `.qr.${qrId}` : ""}`;
  const [pending, setPending] = useState<Receipt | null>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) as Receipt : null;
    } catch { return null; }
  });
  const [attempted, setAttempted] = useState(() => {
    try { return sessionStorage.getItem(storageKey) !== null; } catch { return false; }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void client.from("inventory_orders").select("id,ordered_count,received_count,ordered_metres_per_roll,expected_delivery_date,supplier_reference")
      .eq("product_id", productId).eq("is_closed", false).then(({ data, error: err }) => {
        if (active) { if (err) setError(true); else setOrders((data as Order[]).filter(o => o.received_count < o.ordered_count)); setReady(!err); }
      });
    return () => { active = false; };
  }, [client, productId]);
  const order = orders.find(o => o.id === selected) ?? null;
  function prepare() {
    const actual = Number(count); const length = Number(metres);
    if (!Number.isSafeInteger(actual) || actual <= 0 || (kind === "substrate" && (!Number.isSafeInteger(length) || length <= 0 || (!order && !stockLengths.includes(length))))) { setError(true); return; }
    setError(false); setPending({ operation: crypto.randomUUID(), count: actual, metres: kind === "substrate" ? length : null, order });
  }
  async function confirm() {
    if (!pending || busy) return;
    setBusy(true); setError(false);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(pending));
      setAttempted(true);
      const args = { operation_id: pending.operation, product_id: productId, item_count: pending.count, metres_per_roll: pending.metres, order_id: pending.order?.id ?? null };
      const { error: err } = await client.rpc(qrId ? "receive_inventory_qr" : "receive_inventory", qrId ? { ...args, qr_id: qrId } : args);
      if (err) throw err;
      sessionStorage.removeItem(storageKey);
      onComplete();
    } catch { setError(true); } finally { setBusy(false); }
  }
  const content = <section className="substrate-form receive-form" aria-label={text("Receive stock", "Modtag lager")}>
    <h3>{text("Receive", "Modtag")} · {name}</h3><p>{text("Location", "Placering")}: {location}</p>
    {error ? <p role="alert">{attempted
      ? text("Could not confirm the receipt. Retry this same receipt; it may already have succeeded.", "Modtagelsen kunne ikke bekræftes. Prøv samme modtagelse igen; den kan allerede være gennemført.")
      : text("Check the receipt details and try again.", "Kontrollér oplysningerne, og prøv igen.")}</p> : null}
    {!pending ? <>
      <label><span>{text("Pending order (optional)", "Ventende ordre (valgfri)")}</span><select disabled={!ready} value={selected} onChange={e => { setSelected(e.target.value); const chosen = orders.find(o => o.id === e.target.value); if (chosen?.ordered_metres_per_roll) setMetres(String(chosen.ordered_metres_per_roll)); }}>
        <option value="">{text("No order", "Ingen ordre")}</option>{orders.map(o => <option key={o.id} value={o.id}>{o.supplier_reference || o.id} · {o.ordered_count - o.received_count} / {o.ordered_count} · {o.expected_delivery_date}</option>)}
      </select></label>
      <label><span>{text("Actual full items", "Faktisk antal hele enheder")}</span><input type="number" min="1" step="1" value={count} onChange={e => { setCount(e.target.value); }} /></label>
      {kind === "substrate" ? <label><span>{text("Actual metres per roll", "Faktisk meter pr. rulle")}</span><input type="number" min="1" step="1" value={metres} onChange={e => { setMetres(e.target.value); }} /></label> : null}
      {kind === "substrate" && !order ? <p>{text("Without an order, enter an existing roll length.", "Uden en ordre skal du indtaste en eksisterende rullelængde.")} {stockLengths.join(", ") || "—"} m</p> : null}
      <div className="inventory-actions"><button type="button" disabled={!ready} onClick={prepare}>{text("Review receipt", "Gennemse modtagelse")}</button><button type="button" onClick={onClose}>{text("Cancel", "Annuller")}</button></div>
    </> : <>
      <p>{text("Actual", "Faktisk")}: {pending.count} {kind === "substrate" ? text("rolls", "ruller") : text("containers", "beholdere")} {pending.metres !== null ? `× ${String(pending.metres)} m` : `× ${String(weight)} kg`}</p>
      <p>{text("Stock increase", "Lagertilgang")}: {pending.metres !== null ? `${String(pending.count * pending.metres)} m` : `${String(pending.count * (weight ?? 0))} kg`}</p>
      {pending.order ? <p>{text("Ordered", "Bestilt")}: {pending.order.ordered_count} {pending.order.ordered_metres_per_roll !== null ? `× ${String(pending.order.ordered_metres_per_roll)} m` : ""}; {text("remaining before receipt", "resterende før modtagelse")}: {pending.order.ordered_count - pending.order.received_count}.
        {" "}{pending.count !== pending.order.ordered_count - pending.order.received_count || pending.metres !== pending.order.ordered_metres_per_roll ? text("Receipt differs from order.", "Modtagelsen afviger fra ordren.") : text("Receipt matches order.", "Modtagelsen svarer til ordren.")}</p> : null}
      <div className="inventory-actions"><button type="button" disabled={busy} onClick={() => { void confirm(); }}>{text("Confirm receipt", "Bekræft modtagelse")}</button>
      {!attempted ? <button type="button" disabled={busy} onClick={() => { setPending(null); }}>{text("Back", "Tilbage")}</button> : null}</div>
    </>}
  </section>;
  return modal ? <InventoryModal title={`${text("Receive", "Modtag")} · ${name}`} busy={busy || attempted} onClose={onClose} returnFocus={returnFocus}>{content}</InventoryModal> : content;
}
