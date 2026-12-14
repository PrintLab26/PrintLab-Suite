import QRCode from "qrcode";
export async function labelImage(id:string,title:string,description:string,color:string) {
  const qr=document.createElement("canvas"); await QRCode.toCanvas(qr,"printlab-material:v1:"+id,{width:400,margin:4});
  const canvas=document.createElement("canvas"); canvas.width=500; canvas.height=530; const ctx=canvas.getContext("2d"); if(!ctx) throw new Error("canvas");
  ctx.fillStyle="#ffffff"; ctx.fillRect(0,0,500,530); ctx.fillStyle=color; ctx.font="bold 24px sans-serif"; ctx.textAlign="center"; ctx.fillText(title,250,35,480);
  ctx.fillStyle="#111111"; ctx.font="18px sans-serif"; ctx.fillText(description,250,65,480); ctx.drawImage(qr,50,90); return canvas.toDataURL("image/png");
}
