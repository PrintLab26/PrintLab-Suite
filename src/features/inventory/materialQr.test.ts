import { expect, it } from "vitest";
import QRCode from "qrcode";
import jsQR from "jsqr";

it("encodes a versioned opaque identifier that a QR scanner can decode", () => {
  const value="printlab-material:v1:12345678-1234-4234-8234-123456789abc";
  const qr=QRCode.create(value,{errorCorrectionLevel:"M"});
  const scale=8, margin=4, size=(qr.modules.size+margin*2)*scale;
  const pixels=new Uint8ClampedArray(size*size*4).fill(255);
  for(let y=0;y<qr.modules.size;y++) for(let x=0;x<qr.modules.size;x++) if(qr.modules.get(y,x)) {
    for(let dy=0;dy<scale;dy++) for(let dx=0;dx<scale;dx++) {const i=((y+margin)*scale+dy)*size*4+((x+margin)*scale+dx)*4; pixels[i]=0; pixels[i+1]=0; pixels[i+2]=0;}
  }
  expect(jsQR(pixels,size,size)?.data).toBe(value);
});
