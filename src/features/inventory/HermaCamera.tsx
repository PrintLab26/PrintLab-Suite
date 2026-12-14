import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../shared/i18n/I18nContext";
import { decodeHermaImage } from "./hermaImageDecoder";

/** Camera input only. The caller must review and validate the resulting code. */
export function HermaCamera({ onCode }: { onCode: (code: string) => void }) {
  const { language } = useI18n();
  const text = (en: string, da: string) => language === "da" ? da : en;
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generation = useRef(0);
  const onCodeRef = useRef(onCode);
  useEffect(() => { onCodeRef.current = onCode; }, [onCode]);
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(false);

  function release() {
    generation.current += 1;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach(track => { track.stop(); });
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }
  function stop() { release(); setActive(false); setStarting(false); }
  useEffect(() => () => { release(); }, []);

  async function start() {
    if (starting || active) return;
    setError(false); setStarting(true);
    const request = ++generation.current;
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (request !== generation.current) { media.getTracks().forEach(track => { track.stop(); }); return; }
      const element = video.current;
      if (!element) { media.getTracks().forEach(track => { track.stop(); }); throw new Error("video"); }
      stream.current = media;
      element.srcObject = media;
      setActive(true);
      await element.play();
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!context) throw new Error("canvas");
      const scan = async () => {
        if (request !== generation.current) return;
        try {
          if (element.readyState >= 2 && element.videoWidth > 0 && element.videoHeight > 0) {
            canvas.width = element.videoWidth; canvas.height = element.videoHeight;
            context.drawImage(element, 0, 0);
            const code = await decodeHermaImage(canvas.toDataURL("image/jpeg", 0.9));
            if (request !== generation.current) return;
            if (code) { stop(); onCodeRef.current(code); return; }
          }
          if (request === generation.current) timer.current = setTimeout(() => { void scan(); }, 250);
        } catch {
          if (request === generation.current) { stop(); setError(true); }
        }
      };
      await scan();
    } catch {
      if (request === generation.current) { stop(); setError(true); }
    } finally {
      if (request === generation.current) setStarting(false);
    }
  }

  return <div>
    <video ref={video} playsInline muted aria-label={text("HERMA camera preview", "HERMA-kameravisning")} style={{ display: active ? "block" : "none", maxWidth: "100%" }} />
    {error ? <p role="alert">{text("Camera unavailable or permission denied. Enter the barcode instead.", "Kameraet er utilgængeligt, eller tilladelse blev afvist. Indtast stregkoden i stedet.")}</p> : null}
    {active || starting
      ? <button type="button" onClick={stop}>{text("Stop HERMA camera", "Stop HERMA-kamera")}</button>
      : <button type="button" onClick={() => { void start(); }}>{text("Scan HERMA barcode", "Scan HERMA-stregkode")}</button>}
  </div>;
}
