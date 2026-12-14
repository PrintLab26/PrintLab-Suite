import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useI18n } from "../../shared/i18n/I18nContext";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { CoatingAdapter } from "./infrastructure/coatingAdhesiveAdapter";
import { SupabaseInventoryAdapter } from "./infrastructure/supabaseInventoryAdapter";
import { fieldsFor, optionalFieldsFor, parseCsv, previewCsv, type Field, type Kind, type Mapping } from "./importPreview";
import { reconcileImportCount } from "./importReconciliation";
import { ImportApproval } from "./ImportApproval";
import { ImportRecords } from "./ImportRecords";

const labels: Record<Field,[string,string]> = {name:["Product name","Produktnavn"],location:["Storage location","Lagerplacering"],threshold:["Low-stock threshold","Minimumslager"],quantity:["Full rolls or containers","Hele ruller eller beholdere"],supplier:["Supplier","Leverandør"],code:["Supplier product code","Leverandørens produktkode"],width:["Width (mm)","Bredde (mm)"],length:["Metres per roll","Meter pr. rulle"],weight:["Kilograms per container","Kilogram pr. beholder"],reporting:["Reporting group","Rapporteringsgruppe"],notes:["Technical notes","Tekniske noter"],family:["Material family","Materialefamilie"],appearance:["Appearance","Udseende"],thickness:["Thickness (µm)","Tykkelse (µm)"],grammage:["Grammage (g/m²)","Gramvægt (g/m²)"],treatment:["Treatment","Behandling"],core:["Core diameter (mm)","Kernediameter (mm)"],face:["Face material code","Overfladematerialekode"],adhesive:["Adhesive code","Limkode"],liner:["Liner code","Linerkode"]};
const online = () => navigator.onLine;
export function ImportPreviewPage() {
  const {language}=useI18n(); const t=(en:string,da:string)=>language==="da"?da:en;
  const client=useMemo(()=>getSupabaseBrowserClient(),[]);
  const generation=useRef(0);
  const [kind,setKind]=useState<Kind>("substrate"); const [file,setFile]=useState<{headers:string[];rows:string[][]}|null>(null);
  const [mapping,setMapping]=useState<Mapping>({}); const [existing,setExisting]=useState<string[]>([]); const [error,setError]=useState("");
  const [constructions,setConstructions]=useState<{supplier:string;code:string}[]>([]);
  const [counts,setCounts]=useState<Record<number,string>>({});
  const [skips,setSkips]=useState<Record<number,string>>({});
  const [original,setOriginal]=useState<File|null>(null);
  function clear(){generation.current++;setFile(null);setMapping({});setExisting([]);setConstructions([]);setCounts({});setSkips({});setOriginal(null);}
  useEffect(()=>{
    const activeGeneration=generation;
    function offline(){clear();setError("offline");}
    window.addEventListener("offline",offline);
    const {data}=client.auth.onAuthStateChange(event=>{if(event==="SIGNED_OUT") {clear();setError("access");}});
    return ()=>{activeGeneration.current++;window.removeEventListener("offline",offline);data.subscription.unsubscribe();};
  },[client]);
  async function load(event:ChangeEvent<HTMLInputElement>) {
    const selected=event.currentTarget.files?.[0]; event.currentTarget.value=""; clear(); setError("");
    if(!selected)return;
    const request=generation.current;
    try {
      if(!online()) throw new Error("offline");
      const access=await client.rpc("import_preview_access"); if(access.error || access.data!=="ready") throw new Error("access");
      if(!selected.name.toLowerCase().endsWith(".csv") || selected.size>5_000_000) throw new Error("file");
      const parsed=parseCsv(await selected.text());
      const products=kind==="substrate" ? await new SupabaseInventoryAdapter(client).listSubstrateProducts(true) : await new CoatingAdapter(client).list(true);
      const withdrawn=await client.rpc("withdrawn_import_product_ids");
      if(withdrawn.error || !Array.isArray(withdrawn.data)) throw new Error("access");
      const withdrawnIds=new Set((withdrawn.data as {product_id:string}[]).map(row=>row.product_id));
      const candidates=products.filter(product=>!withdrawnIds.has(product.id));
      if(!online()) throw new Error("offline");
      const check=await client.rpc("import_preview_access"); if(check.error || check.data!=="ready") throw new Error("access");
      if(request===generation.current){setExisting(candidates.map(p=>p.displayName));setConstructions(candidates.flatMap(p=>"supplierManufacturer" in p ? [{supplier:p.supplierManufacturer,code:p.supplierProductCode}] : []));setFile(parsed);setOriginal(selected);}
    } catch(e) {if(request===generation.current)setError(e instanceof Error ? e.message : "file");}
  }
  const preview=file?previewCsv(kind,file.rows,file.headers,mapping,existing,new Set(Object.entries(skips).filter(([,reason])=>reason.trim()).map(([row])=>Number(row))),constructions):[];
  const unmapped=file?.headers.filter((_,index)=>!Object.values(mapping).includes(index)) ?? [];
  const flagged=preview.filter(row=>row.issues.length>0 && !skips[row.rowNumber]?.trim()).length;
  const ready=preview.filter(row=>row.issues.length===0 && !skips[row.rowNumber]?.trim());
  const proposed=kind==="substrate" ? new Set(ready.map(row=>row.groupKey)).size : ready.length;
  return <section className="inventory-page"><h2>{t("Import preview","Importforhåndsvisning")}</h2>
    <p>{t("Choose a CSV file and map its columns. This preview is temporary and does not change stock.","Vælg en CSV-fil og tilknyt kolonnerne. Forhåndsvisningen er midlertidig og ændrer ikke lageret.")}</p>
    <label><span>{t("Material type","Materialetype")}</span><select value={kind} onChange={e=>{clear();setKind(e.target.value as Kind);}}><option value="substrate">{t("Substrates","Substrater")}</option><option value="coating_adhesive">{t("Coatings and adhesives","Lak og lim")}</option></select></label>
    <label><span>{t("CSV file","CSV-fil")}</span><input type="file" accept=".csv,text/csv" onChange={e=>{void load(e);}} /></label>
    {error?<p role="alert">{error==="offline"?t("A live connection is required. Preview cleared.","En aktiv forbindelse er påkrævet. Forhåndsvisningen er ryddet."):error==="access"?t("Owner access could not be verified.","Ejers adgang kunne ikke bekræftes."):t("The file could not be read. Use a valid CSV file up to 5 MB.","Filen kunne ikke læses. Brug en gyldig CSV-fil på højst 5 MB.")}</p>:null}
    {file?<><h3>{t("Map columns","Tilknyt kolonner")}</h3>{[...fieldsFor(kind),...optionalFieldsFor(kind)].map(field=><label key={field}><span>{labels[field][language==="da"?1:0]}{optionalFieldsFor(kind).includes(field)?` (${t("optional","valgfri")})`:""}</span><select value={mapping[field]??""} onChange={e=>{const value=e.target.value;setCounts({});setMapping(previous=>({...previous,[field]:value===""?undefined:Number(value)}));}}><option value="">{t("Not mapped","Ikke tilknyttet")}</option>{file.headers.map((header,index)=><option key={index} value={index}>{header}</option>)}</select></label>)}
      <p>{t("Unmapped source columns","Ikke-tilknyttede kildekolonner")}: {unmapped.length?unmapped.join(", "):t("None","Ingen")}</p>
      <p>{t("Proposed create","Foreslået oprettelse")}: {proposed} · {t("Flagged","Markeret")}: {flagged} · {t("Skip","Spring over")}: {preview.filter(row=>skips[row.rowNumber]?.trim()).length}</p>
      <ul>{preview.map(row=><li className="substrate-card" key={row.rowNumber}><strong>{t("Row","Række")} {row.rowNumber}</strong>{[...fieldsFor(kind),...optionalFieldsFor(kind)].filter(field=>row.values[field] || fieldsFor(kind).includes(field)).map(field=><p key={field}>{labels[field][language==="da"?1:0]}: {row.values[field] || "—"}</p>)}<p>{row.issues.length?row.issues.map(issue=>issue.startsWith("missing:")?`${t("Missing","Mangler")} ${labels[issue.slice(8) as Field][language==="da"?1:0]}`:issue.startsWith("invalid:")?`${t("Invalid","Ugyldig")} ${labels[issue.slice(8) as Field][language==="da"?1:0]}`:({mapping:t("Complete unique column mappings","Udfyld unikke kolonnetilknytninger"),structure:t("Column count does not match","Antal kolonner stemmer ikke"),unmapped:t("Unmapped source value","Ikke-tilknyttet kildeværdi"),duplicate:t("Possible duplicate in file","Mulig dublet i fil"),conflicting_product:t("Conflicting product details","Modstridende produktoplysninger"),existing:t("Possible existing product","Muligt eksisterende produkt")}[issue] ?? issue)).join("; "):t("Ready for review","Klar til gennemgang")}</p></li>)}</ul>
      {preview.map(row=><label key={row.rowNumber}><span>{t("Skip reason (optional)","Årsag til at springe over (valgfri)")} · {t("row","række")} {row.rowNumber}</span><input value={skips[row.rowNumber] ?? ""} onChange={e=>{setSkips(current=>({...current,[row.rowNumber]:e.target.value}));}} /></label>)}
      <h3>{t("Physical reconciliation","Fysisk optælling")}</h3><p>{t("Enter the physically counted whole rolls or containers. No stock changes until the owner approves the import.","Indtast det fysisk optalte antal hele ruller eller beholdere. Lageret ændres først, når ejeren godkender importen.")}</p>
      {ready.map(row=>{const count=counts[row.rowNumber] ?? ""; const result=reconcileImportCount(row.values.quantity ?? "",count);return <div className="substrate-card" key={row.rowNumber}><p>{t("Row","Række")} {row.rowNumber}: {row.values.name}</p><label><span>{t("Physical count","Fysisk antal")} ({t("row","række")} {row.rowNumber})</span><input inputMode="numeric" value={count} onChange={e=>{setCounts(current=>({...current,[row.rowNumber]:e.target.value}));}} /></label>{result?<p>{t("Source","Kilde")}: {result.source} · {t("Physical","Fysisk")}: {result.physical} · {t("Difference","Forskel")}: {result.difference}</p>:count?<p role="alert">{t("Enter a non-negative whole number.","Indtast et ikke-negativt heltal.")}</p>:null}</div>;})}
      {original?<ImportApproval file={original} kind={kind} mapping={mapping} preview={preview} counts={counts} skips={skips} />:null}
      <button type="button" onClick={clear}>{t("Discard preview","Kassér forhåndsvisning")}</button></>:null}
    <ImportRecords />
  </section>;
}
