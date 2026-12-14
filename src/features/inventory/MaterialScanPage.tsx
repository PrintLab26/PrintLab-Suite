import { useEffect, useMemo, useRef, useState } from "react";
import jsQR from "jsqr";
import { getSupabaseBrowserClient } from "../../shared/api/supabaseBrowserClient";
import { useI18n } from "../../shared/i18n/I18nContext";
import { SupabaseInventoryAdapter, type SubstrateProduct } from "./infrastructure/supabaseInventoryAdapter";
import { CoatingAdapter, type CoatingProduct } from "./infrastructure/coatingAdhesiveAdapter";
import { ReceiveForm } from "./ReceiveForm";
import { PickForm } from "./PickForm";

const prefix = "printlab-material:v1:";
type Result = { product_id: string; product_kind: string; action: "receive" | "pick" };
type Selection = { qrId: string; action: "receive" | "pick"; substrate?: SubstrateProduct; coating?: CoatingProduct };

export function MaterialScanPage() {
  const { language } = useI18n();
  const text = (en: string, da: string) => language === "da" ? da : en;
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const frame = useRef<number | null>(null);
  const resolving = useRef(false);
  const cameraRequest = useRef(0);
  const [value, setValue] = useState("");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [error, setError] = useState("");
  const [camera, setCamera] = useState(false);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);

  function stopCamera() {
    cameraRequest.current += 1;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    stream.current?.getTracks().forEach(track => { track.stop(); });
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setCamera(false); setStarting(false);
  }
  useEffect(() => () => {
    cameraRequest.current += 1;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    stream.current?.getTracks().forEach(track => { track.stop(); });
  }, []);

  async function resolve(raw: string) {
    if (resolving.current) return;
    resolving.current = true; setBusy(true); setError(""); setCompleted(false);
    try {
      const id = raw.startsWith(prefix) ? raw.slice(prefix.length) : "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error("invalid");
      const response = await client.rpc("resolve_material_qr", { qr_id: id }) as { data: Result[] | null; error: unknown };
      const result = response.data?.[0];
      if (response.error || !result || !["receive", "pick"].includes(result.action)) throw new Error("invalid");
      if (result.product_kind === "substrate") {
        const product = (await new SupabaseInventoryAdapter(client).listSubstrateProducts()).find(p => p.id === result.product_id);
        if (!product) throw new Error("invalid");
        setSelection({ qrId: id, action: result.action, substrate: product });
      } else if (result.product_kind === "coating_adhesive") {
        const product = (await new CoatingAdapter(client).list(false)).find(p => p.id === result.product_id);
        if (!product) throw new Error("invalid");
        setSelection({ qrId: id, action: result.action, coating: product });
      } else throw new Error("invalid");
      stopCamera();
    } catch { setError(text("Code not recognized, inactive, or unavailable. No stock was changed.", "Koden genkendes ikke, er inaktiv eller utilgængelig. Lageret er ikke ændret.")); stopCamera(); }
    finally { resolving.current = false; setBusy(false); }
  }

  async function startCamera() {
    setError("");
    setStarting(true);
    const request = ++cameraRequest.current;
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (request !== cameraRequest.current) { media.getTracks().forEach(track => { track.stop(); }); return; }
      stream.current = media; setCamera(true);
      if (!video.current) { media.getTracks().forEach(track => { track.stop(); }); return; }
      video.current.srcObject = media;
      await video.current.play();
      const canvas = document.createElement("canvas"); const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("canvas");
      const scan = () => {
        const v = video.current;
        if (v && v.readyState >= 2 && v.videoWidth && v.videoHeight) {
          canvas.width = v.videoWidth; canvas.height = v.videoHeight; ctx.drawImage(v, 0, 0);
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(pixels.data, pixels.width, pixels.height);
          if (code) { void resolve(code.data); return; }
        }
        frame.current = requestAnimationFrame(scan);
      };
      frame.current = requestAnimationFrame(scan);
    } catch { if (request === cameraRequest.current) { stopCamera(); setError(text("Camera unavailable or permission denied. Use a scanner or enter the code.", "Kameraet er utilgængeligt, eller tilladelse blev afvist. Brug en scanner eller indtast koden.")); } }
    finally { if (request === cameraRequest.current) setStarting(false); }
  }
  const close = () => { setSelection(null); setValue(""); };
  const complete = () => { close(); setCompleted(true); };
  const substrate = selection?.substrate; const coating = selection?.coating;
  return <section className="inventory-page">
    <h2>{text("Scan material", "Scan materiale")}</h2>
    <a href="#/inventory/offline">{text("Offline movements", "Offline lagerbevægelser")}</a>
    <p><a href="#/inventory/herma-receive">{text("HERMA Receive", "HERMA-modtagelse")}</a></p>
    {error ? <p role="alert">{error}</p> : null}
    {completed ? <p role="status">{text("Movement confirmed.", "Lagerbevægelsen er bekræftet.")}</p> : null}
    {!selection ? <>
      <p>{text("Scan a Receive or Pick label. Stock changes only after confirmation.", "Scan en Modtag- eller Pluk-etiket. Lageret ændres først efter bekræftelse.")}</p>
      <video ref={video} playsInline muted aria-label={text("Camera preview", "Kameravisning")} style={{ display: camera ? "block" : "none", maxWidth: "100%" }} />
      {camera ? <button type="button" onClick={stopCamera}>{text("Stop camera", "Stop kamera")}</button> : <button type="button" disabled={busy || starting} onClick={() => { void startCamera(); }}>{text("Start camera", "Start kamera")}</button>}
      <form onSubmit={event => { event.preventDefault(); void resolve(value.trim()); }}>
        <label><span>{text("Scanner input", "Scannerinput")}</span><input value={value} onChange={event => { setValue(event.target.value); }} autoComplete="off" /></label>
        <button type="submit" disabled={busy}>{text("Open scanned code", "Åbn scannet kode")}</button>
      </form>
    </> : null}
    {selection && substrate ? selection.action === "receive"
      ? <ReceiveForm productId={substrate.id} name={`${substrate.displayName} · ${String(substrate.widthMm)} mm`} location={substrate.storageLocation} kind="substrate" stockLengths={substrate.stockGroups.map(g => g.metresPerRoll)} qrId={selection.qrId} onClose={close} onComplete={complete} />
      : <PickForm productId={substrate.id} name={`${substrate.displayName} · ${String(substrate.widthMm)} mm`} location={substrate.storageLocation} groups={substrate.stockGroups} qrId={selection.qrId} onClose={close} onComplete={complete} /> : null}
    {selection && coating ? selection.action === "receive"
      ? <ReceiveForm productId={coating.id} name={coating.displayName} location={coating.location} kind="coating_adhesive" weight={coating.kilogramsPerContainer} qrId={selection.qrId} onClose={close} onComplete={complete} />
      : <PickForm productId={coating.id} name={coating.displayName} location={coating.location} weight={coating.kilogramsPerContainer} qrId={selection.qrId} onClose={close} onComplete={complete} /> : null}
  </section>;
}
