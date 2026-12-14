// D-149: parse only the supplied CSV; never infer mappings or alter stock.
export type Kind = "substrate" | "coating_adhesive";
export type Field = "name" | "location" | "threshold" | "supplier" | "code" | "width" | "length" | "quantity" | "weight" | "reporting" | "notes" | "family" | "appearance" | "thickness" | "grammage" | "treatment" | "core" | "face" | "adhesive" | "liner";
export const commonFields: Field[] = ["name", "location", "threshold", "quantity"];
export function fieldsFor(kind: Kind): Field[] {
  return kind === "substrate" ? [...commonFields, "supplier", "code", "width", "length"] : [...commonFields, "weight"];
}
export function optionalFieldsFor(kind: Kind): Field[] { return kind === "substrate" ? ["reporting","notes","family","appearance","thickness","grammage","treatment","core","face","adhesive","liner"] : []; }
export function parseCsv(input: string): { headers: string[]; rows: string[][] } {
  const rows: string[][] = []; let row: string[] = []; let value = ""; let quoted = false; let closed = false;
  const text = input.replace(/^\uFEFF/, "");
  for (let i=0; i<text.length; i++) {
    const c=text.charAt(i);
    if (quoted) { if (c==='"') { if (text[i+1]==='"') { value+='"'; i++; } else { quoted=false; closed=true; } } else value+=c; continue; }
    if (c==='"') { if (value || closed) throw new Error("invalid_csv"); quoted=true; }
    else if (c==="," || c==='\n' || c==='\r') { row.push(value); value=""; closed=false; if (c!==",") { if (c==='\r' && text[i+1]==='\n') i++; rows.push(row); row=[]; } }
    else { if (closed) throw new Error("invalid_csv"); value+=c; }
  }
  if (quoted) throw new Error("invalid_csv");
  if (row.length || value || closed) { row.push(value); rows.push(row); }
  const headers=rows.shift();
  if (!headers || !headers.length || headers.some(h=>!h.trim()) || new Set(headers.map(h=>h.trim().toLowerCase())).size!==headers.length || !rows.length) throw new Error("invalid_csv");
  return { headers, rows };
}
export type Mapping = Partial<Record<Field, number>>;
export type PreviewRow = { rowNumber: number; values: Partial<Record<Field,string>>; issues: string[]; groupKey: string | null };
export function previewCsv(kind: Kind, rows: string[][], headers: string[], mapping: Mapping, existingNames: string[], skipped: ReadonlySet<number> = new Set(), existingConstructions: readonly {supplier:string;code:string}[] = []): PreviewRow[] {
  const required=fieldsFor(kind); const fields=[...required,...optionalFieldsFor(kind)]; const used=fields.map(f=>mapping[f]).filter((n):n is number=>n!==undefined);
  const mappingInvalid=required.some(f=>mapping[f]===undefined) || used.some(x=>x<0 || x>=headers.length) || new Set(used).size!==used.length;
  const existing=new Set(existingNames.map(n=>n.trim().toLocaleLowerCase()));
  const names=new Map<string,number>();
  if (!mappingInvalid && mapping.name!==undefined) rows.forEach((row,index)=>{ if(skipped.has(index+2)) return; const name=(row[mapping.name ?? 0] ?? "").trim().toLocaleLowerCase(); if(name) names.set(name,(names.get(name) ?? 0)+1); });
  const result=rows.map((row,index):PreviewRow=>{
    const values: Partial<Record<Field,string>>={}; const issues: string[]=[];
    if(row.length!==headers.length) issues.push("structure");
    if(mappingInvalid) issues.push("mapping");
    for(const field of fields) { const column=mapping[field]; const value=column===undefined ? "" : (row[column] ?? "").trim(); values[field]=value; if(!value && required.includes(field)) issues.push(`missing:${field}`); }
    if(row.some((value,column)=>value.trim() && !used.includes(column))) issues.push("unmapped");
    for(const field of ["threshold","quantity"] as Field[]) { const v=values[field]; if(v && (!/^\d+$/.test(v) || !Number.isSafeInteger(Number(v)) || Number(v)>2147483647)) issues.push(`invalid:${field}`); }
    for(const field of (kind==="substrate" ? ["width","length","thickness","grammage","core"] : ["weight"]) as Field[]) {
      const v=values[field]; const limit=field==="length" ? 2147483647 : field==="weight" ? 999999999.999 : 9999999.999;
      if(v && (!/^\d+(?:\.\d+)?$/.test(v) || !Number.isFinite(Number(v)) || Number(v)<=0 || Number(v)>limit || (v.split(".")[1]?.length ?? 0)>(field==="length"?0:3))) issues.push(`invalid:${field}`);
    }
    const name=values.name?.toLocaleLowerCase(); if(kind!=="substrate" && name && (names.get(name) ?? 0)>1) issues.push("duplicate");
    if((name && existing.has(name)) || (kind==="substrate" && values.supplier && values.code && existingConstructions.some(existing=>existing.supplier.toLocaleLowerCase()===values.supplier?.toLocaleLowerCase() && existing.code.toLocaleLowerCase()===values.code?.toLocaleLowerCase()))) issues.push("existing");
    return {rowNumber:index+2,values,issues,groupKey:null};
  });
  if(kind==="substrate" && !mappingInvalid) {
    const groups=new Map<string,PreviewRow[]>();
    for(const row of result) {
      if(skipped.has(row.rowNumber)) continue;
      if(!row.values.supplier || !row.values.code) continue;
      const key=JSON.stringify([row.values.supplier,row.values.code]);
      const group=groups.get(key) ?? [];group.push(row);groups.set(key,group);
    }
    const details:Field[]=["name","location","threshold","supplier","code","width",...optionalFieldsFor(kind)];
    for(const [key,group] of groups) {
      const fingerprints=new Set(group.map(row=>JSON.stringify(details.map(field=>row.values[field] ?? ""))));
      if(fingerprints.size>1) { for(const row of group) row.issues.push("conflicting_product"); continue; }
      const lengths=new Map<number,number>();
      for(const row of group) { const length=Number(row.values.length); if(Number.isInteger(length) && length>0) lengths.set(length,(lengths.get(length) ?? 0)+1); }
      for(const row of group) { row.groupKey=key; if((lengths.get(Number(row.values.length)) ?? 0)>1) row.issues.push("duplicate"); }
    }
  }
  return result;
}
