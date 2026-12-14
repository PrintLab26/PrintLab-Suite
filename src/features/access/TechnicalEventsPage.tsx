import { useEffect,useMemo,useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { TechnicalIncidents } from "./TechnicalIncidents";

type Event={reference_id:string;occurred_at:string;environment:string;build_version:string;module_name:string;operation_name:string;severity:string;error_code:string;result_code:string};
const columns:[keyof Event,string,string][]=[["occurred_at","Time","Tid"],["reference_id","Reference","Reference"],["environment","Environment","Miljø"],["build_version","Build","Version"],["module_name","Module","Modul"],["operation_name","Operation","Handling"],["severity","Severity","Alvorlighed"],["error_code","Error code","Fejlkode"],["result_code","Result","Resultat"]];
function csvCell(value:string){const safe=/^[\s]*[=+@\-\t\r]/.test(value)?`'${value}`:value;return `"${safe.replaceAll('"','""')}"`;}
export function TechnicalEventsPage(){
  const {language}=useI18n();const text=(en:string,da:string)=>language === "da" ? da : en;
  const client=useMemo(()=>getSupabaseBrowserClient(),[]);
  const [rows,setRows]=useState<Event[]>([]);const [severity,setSeverity]=useState("");const [environment,setEnvironment]=useState("");const [code,setCode]=useState("");const [reference,setReference]=useState("");const [offset,setOffset]=useState(0);const [error,setError]=useState(false);const [busy,setBusy]=useState(false);
  async function fetchPage(mode:"view"|"export",start:number,exportId:string|null){
    const result=await client.rpc("read_technical_events",{p_mode:mode,p_severity:severity || null,p_environment:environment || null,p_code:code.trim() || null,p_reference:reference.trim() || null,p_offset:start,p_limit:100,p_export_id:exportId}) as {data:Event[]|null;error:unknown};
    if(result.error || !result.data) throw new Error("load");return result.data;
  }
  async function load(start:number){setBusy(true);setError(false);try{const data=await fetchPage("view",start,null);setRows(data);setOffset(start);}catch{setError(true);}finally{setBusy(false);}}
  useEffect(()=>{void Promise.resolve().then(()=>load(0));},[]); // eslint-disable-line react-hooks/exhaustive-deps
  async function exportRows(){
    setBusy(true);setError(false);try{
      const exportId=crypto.randomUUID();const all:Event[]=[];
      for(let start=0;start<=10000;start+=100){const page=await fetchPage("export",start,exportId);all.push(...page);if(page.length<100) break;}
      const csv=[columns.map(([,en,da])=>csvCell(text(en,da))).join(","),...all.map(row=>columns.map(([key])=>csvCell(row[key])).join(","))].join("\r\n");
      const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const link=document.createElement("a");link.href=url;link.download=`printlab-technical-${exportId}.csv`;link.click();URL.revokeObjectURL(url);
    }catch{setError(true);}finally{setBusy(false);}
  }
  return <section className="inventory-page"><h2>{text("Technical events","Tekniske hændelser")}</h2><p>{text("Protected diagnostic records are read-only and sanitized.","Beskyttede diagnostiske hændelser er skrivebeskyttede og rensede.")}</p><TechnicalIncidents />
    <div className="substrate-form"><label><span>{text("Severity","Alvorlighed")}</span><select value={severity} onChange={e=>{setSeverity(e.target.value);}}><option value="">{text("All","Alle")}</option><option value="warning">{text("Warning","Advarsel")}</option><option value="error">{text("Error","Fejl")}</option><option value="critical">{text("Critical","Kritisk")}</option></select></label>
    <label><span>{text("Environment","Miljø")}</span><select value={environment} onChange={e=>{setEnvironment(e.target.value);}}><option value="">{text("All","Alle")}</option><option value="development">Development</option><option value="staging">Staging</option><option value="production">Production</option></select></label>
    <label><span>{text("Error code","Fejlkode")}</span><input value={code} onChange={e=>{setCode(e.target.value);}} /></label><label><span>{text("Reference ID","Reference-id")}</span><input value={reference} onChange={e=>{setReference(e.target.value);}} /></label>
    <button type="button" disabled={busy} onClick={()=>{void load(0);}}>{text("Search","Søg")}</button><button type="button" disabled={busy} onClick={()=>{void exportRows();}}>{text("Export sanitized CSV","Eksportér renset CSV")}</button></div>
    {error ? <p role="alert">{text("Events could not be loaded or exported. Check the filters and try again.","Hændelserne kunne ikke indlæses eller eksporteres. Kontrollér filtrene og prøv igen.")}</p> : null}
    <ul>{rows.map(row=><li className="substrate-card" key={row.reference_id}>{columns.map(([key,en,da])=><p key={key}><strong>{text(en,da)}:</strong> {row[key]}</p>)}</li>)}</ul>
    <button type="button" disabled={busy || offset===0} onClick={()=>{void load(Math.max(0,offset-100));}}>{text("Previous","Forrige")}</button><button type="button" disabled={busy || rows.length<100} onClick={()=>{void load(offset+100);}}>{text("Next","Næste")}</button>
  </section>;
}
