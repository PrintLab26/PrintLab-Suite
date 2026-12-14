import { describe,expect,it } from "vitest";
import { parseCsv,previewCsv,type Mapping } from "./importPreview";

const mapping:Mapping={name:0,location:1,threshold:2,quantity:3,weight:4};
describe("CSV import preview",()=>{
  it("parses quoted commas, newlines and escaped quotes",()=>{
    expect(parseCsv('name,location\r\n"A, B","Line 1\nLine ""2"""\r\n').rows).toEqual([["A, B",'Line 1\nLine "2"']]);
  });
  it("rejects malformed or ambiguous headers and unterminated quotes",()=>{
    for(const text of ['A,A\n1,2','A\n"broken','A\n"x"y','A\n']) expect(()=>parseCsv(text)).toThrow();
  });
  it("flags missing mappings, duplicate products, existing products, extra values and invalid quantities",()=>{
    const csv=parseCsv('name,place,min,count,kg,extra\nA,X,1,2,5,unknown\nA,X,1,-1,5,\nB,X,1,0,1.2345,');
    const rows=previewCsv("coating_adhesive",csv.rows,csv.headers,mapping,["B"]);
    expect(rows[0]?.issues).toEqual(expect.arrayContaining(["duplicate","unmapped"]));
    expect(rows[1]?.issues).toEqual(expect.arrayContaining(["duplicate","invalid:quantity"]));
    expect(rows[2]?.issues).toEqual(expect.arrayContaining(["existing","invalid:weight"]));
    expect(previewCsv("coating_adhesive",csv.rows,csv.headers,{},[])[0]?.issues).toContain("mapping");
  });
  it("accepts a fully mapped synthetic substrate group",()=>{
    const csv=parseCsv('name,place,min,count,supplier,code,width,length\nTEST,X,0,2,S,C,330,4000');
    expect(previewCsv("substrate",csv.rows,csv.headers,{name:0,location:1,threshold:2,quantity:3,supplier:4,code:5,width:6,length:7},[])[0]?.issues).toEqual([]);
    const invalid=parseCsv('name,place,min,count,supplier,code,width,length\nTEST,X,0,2,S,C,330,4000.5');
    expect(previewCsv("substrate",invalid.rows,invalid.headers,{name:0,location:1,threshold:2,quantity:3,supplier:4,code:5,width:6,length:7},[])[0]?.issues).toContain("invalid:length");
  });
  it("groups only matching constructions at different lengths and flags conflicts or duplicate lengths",()=>{
    const map:Mapping={name:0,location:1,threshold:2,quantity:3,supplier:4,code:5,width:6,length:7};
    const csv=parseCsv('name,place,min,count,supplier,code,width,length\nTEST,X,0,2,S,C,330,4000\nTEST,X,0,3,S,C,330,3000\nTEST,X,0,1,S,D,330,4000');
    const rows=previewCsv("substrate",csv.rows,csv.headers,map,[]);
    expect(rows.map(row=>row.issues)).toEqual([[],[],[]]);
    expect(rows[0]?.groupKey).toBe(rows[1]?.groupKey);
    expect(rows[2]?.groupKey).not.toBe(rows[0]?.groupKey);
    expect(previewCsv("substrate",csv.rows,csv.headers,map,[],new Set(),[{supplier:"s",code:"c"}])[0]?.issues).toContain("existing");
    const conflict=parseCsv('name,place,min,count,supplier,code,width,length\nTEST,X,0,2,S,C,330,4000\nTEST,Y,0,3,S,C,330,3000');
    expect(previewCsv("substrate",conflict.rows,conflict.headers,map,[]).every(row=>row.issues.includes("conflicting_product"))).toBe(true);
    expect(previewCsv("substrate",conflict.rows,conflict.headers,map,[],new Set([3]))[0]?.issues).toEqual([]);
    const duplicate=parseCsv('name,place,min,count,supplier,code,width,length\nTEST,X,0,2,S,C,330,4000\nTEST,X,0,3,S,C,330,04000');
    expect(previewCsv("substrate",duplicate.rows,duplicate.headers,map,[]).every(row=>row.issues.includes("duplicate"))).toBe(true);
  });
});
