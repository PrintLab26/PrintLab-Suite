import { useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { reconcileImportCount } from "./importReconciliation";
import type { Kind, Mapping, PreviewRow } from "./importPreview";

type Request = { p_id:string; p_kind:Kind; p_file:string; p_mapping:Mapping; p_counts:(number|null)[]; p_skips:(string|null)[] };
export function ImportApproval({file,kind,mapping,preview,counts,skips}:{file:File;kind:Kind;mapping:Mapping;preview:PreviewRow[];counts:Record<number,string>;skips:Record<number,string>}) {
  const {language}=useI18n(); const t=(en:string,da:string)=>language==="da"?da:en;
  const client=useMemo(()=>getSupabaseBrowserClient(),[]);
  const [pending,setPending]=useState<Request|null>(null); const [busy,setBusy]=useState(false);const [error,setError]=useState(false);const [success,setSuccess]=useState(false);
  const [reviewed,setReviewed]=useState<{name:string;length:string;source:number;physical:number|null;skip:string|null}[]>([]);
  const reconciled=preview.map(row=>reconcileImportCount(row.values.quantity ?? "",counts[row.rowNumber] ?? ""));
  const ready=preview.some(row=>!skips[row.rowNumber]?.trim()) && preview.every((row,index)=>!!skips[row.rowNumber]?.trim() || (row.issues.length===0 && reconciled[index]!==null));
  async function review(){
    if(!ready || busy)return;setBusy(true);setError(false);
    try {const bytes=new Uint8Array(await file.arrayBuffer());const hex=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
      setReviewed(preview.map((row,index)=>({name:row.values.name ?? "",length:row.values.length ?? "",source:reconciled[index]?.source ?? 0,physical:skips[row.rowNumber]?.trim()?null:reconciled[index]?.physical ?? null,skip:skips[row.rowNumber]?.trim() || null})));
      setPending({p_id:crypto.randomUUID(),p_kind:kind,p_file:`\\x${hex}`,p_mapping:{...mapping},p_counts:preview.map((row,index)=>skips[row.rowNumber]?.trim()?null:reconciled[index]?.physical ?? null),p_skips:preview.map(row=>skips[row.rowNumber]?.trim() || null)});
    }catch{setError(true);}finally{setBusy(false);}
  }
  async function approve(){
    if(!pending || busy)return;setBusy(true);setError(false);
    try {const result=await client.rpc("approve_inventory_import",pending);if(result.error || result.data!==pending.p_id) throw new Error("approval");setSuccess(true);setPending(null);}
    catch {setError(true);}finally{setBusy(false);}
  }
  if(success)return <p role="status">{t("Import approved. Reload the catalogue to see the opening stock.","Importen er godkendt. Genindlæs kataloget for at se startlageret.")}</p>;
  return <section><h3>{t("Owner approval","Ejers godkendelse")}</h3>
    {error?<p role="alert">{t("The result could not be confirmed. Retry the same approval or check the import record before starting again.","Resultatet kunne ikke bekræftes. Prøv den samme godkendelse igen, eller kontrollér importen før du starter igen.")}</p>:null}
    {!pending?<button type="button" disabled={!ready || busy} onClick={()=>{void review();}}>{t("Review approval","Gennemse godkendelse")}</button>:<><p>{t("Confirm these recorded counts and create opening stock. The original file and review evidence will be retained.","Bekræft disse antal og opret startlageret. Originalfilen og dokumentationen bevares.")}</p><ul>{reviewed.map((row,index)=><li key={index}>{row.name}{row.length?` · ${row.length} m`:""} · {row.skip?`${t("Skip","Spring over")}: ${row.skip}`:`${t("Source","Kilde")}: ${String(row.source)} · ${t("Physical","Fysisk")}: ${String(row.physical ?? "")}`}</li>)}</ul><button type="button" disabled={busy} onClick={()=>{void approve();}}>{t("Approve import","Godkend import")}</button><button type="button" disabled={busy || error} onClick={()=>{setPending(null);}}>{t("Back","Tilbage")}</button></>}
  </section>;
}
