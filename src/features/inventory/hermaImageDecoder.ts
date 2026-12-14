import Quagga from "@ericblade/quagga2";
import { isHermaEan13 } from "./hermaReceipt";

/** Decode one local camera frame; this never performs a lookup or stock write. */
export async function decodeHermaImage(dataUrl: string): Promise<string | null> {
  if (!/^data:image\/(?:png|jpeg|webp);base64,/i.test(dataUrl)) return null;
  try {
    const result = await Quagga.decodeSingle({
      src: dataUrl,
      numOfWorkers: 0,
      decoder: { readers: ["ean_reader"] },
      locate: true,
    }) as { codeResult?: { code?: unknown } } | null;
    const code = result?.codeResult?.code;
    return typeof code === "string" && isHermaEan13(code) ? code : null;
  } catch {
    return null;
  }
}
