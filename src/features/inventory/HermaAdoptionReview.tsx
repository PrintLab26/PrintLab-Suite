import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { SupabaseInventoryAdapter, type SubstrateProduct } from "./infrastructure/supabaseInventoryAdapter";
import { HermaNewProductSummary } from "./HermaNewProductForm";
import type { HermaOfflineDraft } from "./hermaOfflineStore";

type CurrentOrder = { id: string; product_id: string; ordered_count: number; received_count: number; ordered_metres_per_roll: number; version: number | string; supplier_reference: string | null; is_closed: boolean };
type CurrentMapping = { barcode: string; is_active: boolean; version: number | string };

/** Render only inside the protected online review gate. */
export function HermaAdoptionReview({ drafts, busy, onAdopt, onCancel }: { drafts: HermaOfflineDraft[]; busy: boolean; onAdopt: (id: string, reason: string) => void; onCancel: (id: string, reason: string) => void }) {
  const { language } = useI18n(); const text = (en: string, da: string) => language === "da" ? da : en;
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [products, setProducts] = useState<readonly SubstrateProduct[]>([]); const [orders, setOrders] = useState<CurrentOrder[]>([]);
  const [mappings, setMappings] = useState<CurrentMapping[]>([]);
  const [ready, setReady] = useState(false); const [error, setError] = useState(false); const [reason, setReason] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [items, orderRows, mappingRows] = await Promise.all([new SupabaseInventoryAdapter(client).listSubstrateProducts(), client.from("inventory_orders").select("id,product_id,ordered_count,received_count,ordered_metres_per_roll,version,supplier_reference,is_closed"), client.from("herma_product_mappings").select("barcode,is_active,version")]);
        if (orderRows.error || mappingRows.error) throw new Error("HERMA_REVIEW_UNAVAILABLE");
        if (active) { setProducts(items); setOrders(orderRows.data); setMappings(mappingRows.data); setReady(true); }
      } catch { if (active) setError(true); }
    }
    void load(); return () => { active = false; };
  }, [client]);
  return <section><h3>{text("Manager review", "Ledergennemgang")}</h3>
    {error ? <p role="alert">{text("Current product or order details are unavailable. Review cannot continue.", "Aktuelle produkt- eller ordreoplysninger er ikke tilgængelige. Gennemgang kan ikke fortsætte.")}</p> : null}
    {!ready && !error ? <p role="status">{text("Loading current details", "Indlæser aktuelle oplysninger")}</p> : null}
    <label><span>{text("Adoption reason", "Årsag til overtagelse")}</span><input value={reason} onChange={event => { setReason(event.target.value); }} /></label>
    <ul>{drafts.map(d => {
      const product = products.find(p => p.id === d.capture.productId);
      const order = d.capture.orderId ? orders.find(o => o.id === d.capture.orderId) : undefined;
      const mapping = mappings.find(m => m.barcode === d.capture.barcode);
      const mappingMatches = !!mapping && mapping.is_active && Number(mapping.version) === d.capture.mappingVersion;
      const matches = d.capture.newProduct
        ? mappingMatches && !d.capture.orderId && !products.some(p => p.widthMm === d.capture.widthMm
          && p.supplierManufacturer.toLocaleLowerCase() === d.capture.newProduct?.supplierManufacturer.toLocaleLowerCase()
          && p.supplierProductCode.toLocaleLowerCase() === d.capture.newProduct.supplierProductCode.toLocaleLowerCase())
        : mappingMatches && !!product && product.widthMm === d.capture.widthMm && product.version === d.capture.productVersion
          && (!d.capture.orderId || (!!order && !order.is_closed && order.product_id === product.id && Number(order.version) === d.capture.orderVersion));
      const total = d.capture.rows.reduce((sum, row) => sum + row.count, 0);
      const metres = d.capture.rows.reduce((sum, row) => sum + row.count * row.metres, 0);
      return <li key={d.capture.draftId}>
        <p>{d.capture.newProduct ? `${d.capture.newProduct.displayName} · ${String(d.capture.widthMm)} mm` : product ? `${product.displayName} · ${String(product.widthMm)} mm` : d.capture.productId} · {d.capture.barcode}</p>
        {d.capture.newProduct ? <><p>{text("New product creation requires product-management permission and MFA.", "Oprettelse af nyt produkt kræver produktadministration og MFA.")}</p><HermaNewProductSummary product={d.capture.newProduct} /></> : null}
        <p>{text("Reported operator and capture time (not verified)", "Oplyst bruger og registreringstid (ikke bekræftet)")}: {d.capture.userId} · {d.capture.capturedAt}</p>
        <p>{text("Order", "Ordre")}: {order ? `${order.supplier_reference ?? order.id} · ${String(order.ordered_count - order.received_count)} × ${String(order.ordered_metres_per_roll)} m` : d.capture.orderId ?? "—"}</p>
        <ul>{d.capture.rows.map((row, i) => <li key={i}>{row.count} × {row.metres} m · {text("allocated to order", "tildelt ordren")}: {row.orderedCount}</li>)}</ul>
        <p>{total} {text("rolls", "ruller")} · {metres} m · {text("Variance reason", "Afvigelsesårsag")}: {d.capture.varianceReason ?? "—"}</p>
        {ready && !matches ? <p>{text("Current product or order changed; resolve the conflict before confirming.", "Aktuelt produkt eller ordre er ændret; løs konflikten før bekræftelse.")}</p> : null}
        {ready && !matches ? <><p>{text("Cancel the old draft before preparing a new receipt with current details. Cancellation checks whether the original was already received.", "Annullér den gamle kladde, før du opretter en ny modtagelse med aktuelle oplysninger. Annullering kontrollerer, om den oprindelige allerede er modtaget.")}</p>
          <button type="button" disabled={busy || !reason.trim()} onClick={() => { onCancel(d.capture.draftId, reason); }}>{text("Cancel conflicted draft", "Annullér kladde med konflikt")}</button></> : null}
        {d.adoptionId && d.adoptionReason ? <>
          <p>{text("Previous review reason", "Tidligere gennemgangsårsag")}: {d.adoptionReason}</p>
          <p>{text("Check or retry the same submission. The server verifies permission and prevents a duplicate receipt.", "Kontrollér eller prøv samme indsendelse igen. Serveren kontrollerer tilladelse og forhindrer dobbelt modtagelse.")}</p>
          <button type="button" disabled={busy || !ready} onClick={() => { if (d.adoptionReason) onAdopt(d.capture.draftId, d.adoptionReason); }}>{text("Check or retry previous submission", "Kontrollér eller prøv tidligere indsendelse igen")}</button>
        </> : <button type="button" disabled={busy || !ready || !matches || !reason.trim()} onClick={() => { onAdopt(d.capture.draftId, reason); }}>{text("Adopt and confirm", "Overtag og bekræft")}</button>}
      </li>;
    })}</ul>
  </section>;
}
