import { useEffect, useMemo, useState } from "react";
import jsQR from "jsqr";
import { useSearchParams } from "react-router-dom";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { SupabaseInventoryAdapter } from "./infrastructure/supabaseInventoryAdapter";
import { CoatingAdapter } from "./infrastructure/coatingAdhesiveAdapter";
import { labelImage } from "./materialQrLabel";

type Product = { id: string; label: string; kind: string };
type Pair = { id: string; receive_id: string; pick_id: string };
type Pending = { operation: string; product: string; expected: string | null };
const prefix = "printlab-material:v1:";
export function MaterialQrPage() {
  const {language}=useI18n(); const text=(en:string,da:string) => language === "da" ? da : en;
  const client=useMemo(() => getSupabaseBrowserClient(),[]);
  const [params]=useSearchParams();
  const [products,setProducts]=useState<Product[]>([]); const [selected,setSelected]=useState(() => params.get("product") ?? ""); const [pair,setPair]=useState<Pair | null>(null);
  const [images,setImages]=useState<{receive:string;pick:string}|null>(null); const [scan,setScan]=useState(""); const [error,setError]=useState(""); const [busy,setBusy]=useState(false); const [ready,setReady]=useState(false);
  const [pending,setPending]=useState<Pending|null>(() => {try {const raw=sessionStorage.getItem("printlab.qr.pending"); return raw ? JSON.parse(raw) as Pending : null;} catch {return null;}});
  const product=products.find(p => p.id===selected);
  useEffect(() => {void Promise.all([new SupabaseInventoryAdapter(client).listSubstrateProducts(),new CoatingAdapter(client).list(false)]).then(([substrates,coatings]) => {
    setProducts([...substrates.map(p => ({id:p.id,label:`${p.displayName} · ${String(p.widthMm)} mm`,kind:"substrate"})),...coatings.map(p => ({id:p.id,label:p.displayName,kind:"coating_adhesive"}))]);
  }).catch(() => {setError("load");});},[client]);
  useEffect(() => {let active=true; if (!selected) return;
    void client.from("material_qr_pairs").select("id,receive_id,pick_id").eq("product_id",selected).is("retired_at",null).maybeSingle().then(({data,error:err}) => {if(active) {if(err) setError("load"); else {setPair(data);setReady(true);}}});
    return () => {active=false;};},[client,selected]);
  useEffect(() => {let active=true; if(!pair || !product) return;
    const description=`${product.label} · ${product.kind === "substrate" ? "SUBSTRAT / SUBSTRATE" : "LAK / LIM · COATING / ADHESIVE"}`;
    void Promise.all([labelImage(pair.receive_id,"MODTAG / RECEIVE",description,"#12703d"),labelImage(pair.pick_id,"PLUK / PICK",description,"#b51c27")]).then(([receive,pick]) => {if(active) setImages({receive,pick});}).catch(() => {if(active) setError("load");});
    return () => {active=false;};},[pair,product]);
  async function write(request:Pending) {
    setBusy(true); setError("");
    try {sessionStorage.setItem("printlab.qr.pending",JSON.stringify(request)); setPending(request);
      const {error:err}=await client.rpc("write_material_qr_pair",{operation_id:request.operation,product_id:request.product,expected_pair:request.expected});
      if(err) throw err;
      const {data,error:loadError}=await client.from("material_qr_pairs").select("id,receive_id,pick_id").eq("product_id",request.product).is("retired_at",null).single();
      if(loadError) throw loadError; sessionStorage.removeItem("printlab.qr.pending"); setImages(null); setPending(null); setSelected(request.product); setPair(data); setReady(true);
    } catch {setError("uncertain");} finally {setBusy(false);}
  }
  async function testScan(file:File | undefined) {
    if(!file) return; setScan("");
    try {const bitmap=await createImageBitmap(file); const canvas=document.createElement("canvas"); canvas.width=bitmap.width; canvas.height=bitmap.height; const ctx=canvas.getContext("2d"); if(!ctx) throw new Error("canvas"); ctx.drawImage(bitmap,0,0); bitmap.close(); const pixels=ctx.getImageData(0,0,canvas.width,canvas.height); const decoded=jsQR(pixels.data,pixels.width,pixels.height); const value=decoded?.data;
      if(!value?.startsWith(prefix) || !/^[0-9a-f-]{36}$/i.test(value.slice(prefix.length))) throw new Error("invalid");
      const response=await client.rpc("resolve_material_qr",{qr_id:value.slice(prefix.length)}); const data=response.data as unknown as {product_id:string;product_name:string;product_kind:string;action:string}[] | null; if(response.error || !data?.length) throw new Error("invalid");
      const result=data[0]; if(!result) throw new Error("invalid");
      setScan(result.product_id===selected ? `${result.product_name} · ${result.product_kind} · ${result.action}` : text("This code belongs to another product.","Koden tilhører et andet produkt."));
    } catch {setScan(text("Code not recognized or no longer active.","Koden genkendes ikke eller er ikke længere aktiv."));}
  }
  return <section className="inventory-page"><h2>{text("Material QR labels","QR-etiketter til materialer")}</h2><a href="#/inventory/qr-cutover">{text("Migration QR rehearsal","Øvelse for migrerede QR-koder")}</a>
    {error ? <p role="alert">{error === "uncertain" ? text("The operation could not be confirmed. Retry the same request; it may already have succeeded.","Handlingen kunne ikke bekræftes. Prøv samme anmodning igen; den kan allerede være gennemført.") : text("QR labels could not be loaded.","QR-etiketter kunne ikke indlæses.")}</p>:null}
    {pending ? <button type="button" disabled={busy} onClick={() => {void write(pending);}}>{text("Retry same request","Prøv samme anmodning igen")}</button> : <label><span>{text("Product","Produkt")}</span><select value={selected} onChange={e => {setSelected(e.target.value);setPair(null);setImages(null);setReady(false);setScan("");setError("");}}><option value="">{text("Select","Vælg")}</option>{products.map(p => <option key={p.id} value={p.id}>{p.label} · {p.kind === "substrate" ? text("Substrate","Substrat") : text("Coating / adhesive","Lak / lim")}</option>)}</select></label>}
    {product && !pending ? <><button type="button" disabled={busy || !ready} onClick={() => {if(!pair || window.confirm(text("Replace both active codes? Old labels will stop working.","Erstat begge aktive koder? Gamle etiketter holder op med at virke."))) void write({operation:crypto.randomUUID(),product:product.id,expected:pair?.id ?? null});}}>{pair ? text("Replace QR codes","Erstat QR-koder") : text("Generate QR codes","Opret QR-koder")}</button>
      {pair && images ? <><div className="substrate-grid qr-label-sheet">{(["receive","pick"] as const).map(action => <article className="substrate-card" key={action}><h3 style={{color:action === "receive" ? "#12703d" : "#b51c27"}}>{action === "receive" ? "MODTAG / RECEIVE" : "PLUK / PICK"}</h3><p>{product.label} · {product.kind === "substrate" ? text("Substrate","Substrat") : text("Coating / adhesive","Lak / lim")}</p><img src={images[action]} alt={`${action} QR`} width="250" height="265" /><p className="qr-download"><a download={`${action}-${product.id}.png`} href={images[action]}>{text("Download PNG","Download PNG")}</a>{" · "}<button type="button" onClick={() => {void fetch(images[action]).then(response => response.blob()).then(blob => testScan(new File([blob],"test.png",{type:"image/png"})));}}>{text("Test scan","Testscan")} · {action === "receive" ? "RECEIVE" : "PICK"}</button></p></article>)}</div><button type="button" onClick={() => {window.print();}}>{text("Print or save as PDF","Udskriv eller gem som PDF")}</button><label><span>{text("Test scan an image","Testscan et billede")}</span><input type="file" accept="image/*" onChange={e => {void testScan(e.target.files?.[0]);}} /></label>{scan ? <p role="status">{scan}</p> : null}</> : null}</> : null}
  </section>;
}
