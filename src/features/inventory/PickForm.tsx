import { useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { InventoryModal } from "../../shared/components/InventoryModal";

type Group = { id: string; metresPerRoll: number; fullRollCount: number };
type Pending = { operation: string; groupId: string | null; description: string };
export function PickForm({ productId, name, location, groups, weight, qrId, modal = false, returnFocus, onClose, onComplete }: {
  productId: string; name: string; location: string; groups?: readonly Group[]; weight?: number;
  qrId?: string;
  modal?: boolean;
  returnFocus?: HTMLElement | null;
  onClose: () => void; onComplete: () => void;
}) {
  const { language } = useI18n();
  const text = (en: string, da: string) => language === "da" ? da : en;
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const available = groups?.filter(group => group.fullRollCount > 0);
  const [selected, setSelected] = useState(available?.length === 1 ? available[0]?.id ?? "" : "");
  const key = `printlab.pick.${productId}${qrId ? `.qr.${qrId}` : ""}`;
  const [pending, setPending] = useState<Pending | null>(() => { try { const raw = sessionStorage.getItem(key); return raw ? JSON.parse(raw) as Pending : null; } catch { return null; } });
  const [attempted, setAttempted] = useState(() => { try { return sessionStorage.getItem(key) !== null; } catch { return false; } });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const group = available?.find(item => item.id === selected);
  function prepare() {
    if (groups && !group) { setError(true); return; }
    setError(false); setPending({ operation: crypto.randomUUID(), groupId: group?.id ?? null, description: group ? `${String(group.metresPerRoll)} m` : `${String(weight)} kg` });
  }
  async function confirm() {
    if (!pending || busy) return;
    setBusy(true); setError(false);
    try {
      sessionStorage.setItem(key, JSON.stringify(pending)); setAttempted(true);
      const args = { operation_id: pending.operation, product_id: productId, stock_group_id: pending.groupId };
      const { error: err } = await client.rpc(qrId ? "pick_inventory_qr" : "pick_inventory", qrId ? { ...args, qr_id: qrId } : args);
      if (err) throw err;
      sessionStorage.removeItem(key); onComplete();
    } catch { setError(true); } finally { setBusy(false); }
  }
  const content = <section className="substrate-form pick-form" aria-label={text("Pick stock", "Pluk fra lager")}>
    <h3>{text("Pick", "Pluk")} · {name}</h3><p>{text("Location", "Placering")}: {location}</p>
    {error ? <p role="alert">{attempted ? text("Could not confirm the pick. Retry the same pick; it may already have succeeded.", "Plukket kunne ikke bekræftes. Prøv samme pluk igen; det kan allerede være gennemført.") : text("Select an available roll length.", "Vælg en tilgængelig rullelængde.")}</p> : null}
    {!pending ? <>
      {available && available.length > 1 ? <label><span>{text("Roll length taken", "Rullelængde taget")}</span><select value={selected} onChange={e => { setSelected(e.target.value); }}><option value="">{text("Select length", "Vælg længde")}</option>{available.map(item => <option key={item.id} value={item.id}>{item.metresPerRoll} m · {item.fullRollCount}</option>)}</select></label> : null}
      <div className="inventory-actions"><button type="button" onClick={prepare}>{text("Review pick", "Gennemse pluk")}</button><button type="button" onClick={onClose}>{text("Cancel", "Annuller")}</button></div>
    </> : <><p>{text("Stock decrease", "Lagerafgang")}: 1 × {pending.description}</p><div className="inventory-actions"><button type="button" disabled={busy} onClick={() => { void confirm(); }}>{text("Confirm pick", "Bekræft pluk")}</button>{!attempted ? <button type="button" onClick={() => { setPending(null); }}>{text("Back", "Tilbage")}</button> : null}</div></>}
  </section>;
  return modal ? <InventoryModal title={`${text("Pick", "Pluk")} · ${name}`} busy={busy || attempted} onClose={onClose} returnFocus={returnFocus}>{content}</InventoryModal> : content;
}
