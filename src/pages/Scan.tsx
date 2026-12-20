import { useCallback, useEffect, useRef, useState } from "react";
import { detectCard, imageDataToGray, type Detection, type Pt } from "../lib/ring";
import { addressOf } from "../lib/mnemonic";
import { drawLive, playReveal } from "../lib/reveal";
import { copy } from "../lib/util";

type Phase = "idle" | "live" | "reveal" | "done";

export default function Scan() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const work = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef(0);
  const raf = useRef(0);
  const stopReveal = useRef<() => void>(() => {});
  const target = useRef<Pt[] | null>(null);
  const shown = useRef<Pt[] | null>(null);
  const lastSeen = useRef(0);
  const busy = useRef(false);

  const [phase, setPhase] = useState<Phase>("idle");
  const [dims, setDims] = useState({ w: 4, h: 3 });
  const [msg, setMsg] = useState("");
  const [result, setResult] = useState<{ phrase: string; address: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const stopCam = useCallback(() => {
    window.clearInterval(timer.current);
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  useEffect(() => () => { stopCam(); stopReveal.current(); }, [stopCam]);

  const reveal = useCallback((d: Detection, frame: HTMLCanvasElement) => {
    const phrase = d.card!.phrase;
    setResult({ phrase, address: addressOf(phrase, d.card!.path) });
    setPhase("reveal");
    const c = overlay.current!;
    c.width = frame.width; c.height = frame.height;
    stopReveal.current = playReveal({
      canvas: c, frame, H: d.H!, quad: d.quad, bits: d.bits!, words: phrase.split(" "),
      onDone: () => setPhase("done"),
    });
    if (navigator.vibrate) navigator.vibrate(40);
  }, []);

  async function startCam() {
    setMsg("");
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
      });
      stream.current = s;
      const v = videoRef.current!;
      v.srcObject = s;
      await v.play();
      const w = v.videoWidth, h = v.videoHeight;
      setDims({ w, h });
      const c = overlay.current!;
      c.width = w; c.height = h;
      setPhase("live");

      // detection runs a few times a second; the outline is drawn smoothly every frame
      timer.current = window.setInterval(() => {
        if (busy.current) return;
        busy.current = true;
        try {
          const wc = work.current!;
          wc.width = v.videoWidth; wc.height = v.videoHeight;
          const ctx = wc.getContext("2d", { willReadFrequently: true })!;
          ctx.drawImage(v, 0, 0);
          const d = detectCard(imageDataToGray(ctx.getImageData(0, 0, wc.width, wc.height)), wc.width, wc.height);
          if (d?.decoded) {
            stopCam();
            const snap = document.createElement("canvas");
            snap.width = wc.width; snap.height = wc.height;
            snap.getContext("2d")!.drawImage(wc, 0, 0);
            reveal(d, snap);
          } else if (d) { target.current = d.quad; lastSeen.current = performance.now(); }
        } finally { busy.current = false; }
      }, 280);
      const loop = (t: number) => {
        const oc = overlay.current;
        if (oc) {
          if (performance.now() - lastSeen.current > 700) target.current = null;
          const tq = target.current;
          if (tq) shown.current = shown.current ? shown.current.map((p, i) => [p[0] + (tq[i][0] - p[0]) * 0.35, p[1] + (tq[i][1] - p[1]) * 0.35] as Pt) : tq;
          else shown.current = null;
          drawLive(oc.getContext("2d")!, shown.current, t);
        }
        raf.current = requestAnimationFrame(loop);
      };
      raf.current = requestAnimationFrame(loop);
    } catch {
      setMsg(window.isSecureContext ? "Couldn't open the camera. You can upload a photo instead." : "The camera needs HTTPS — open the published address, or upload a photo.");
    }
  }

  async function onFile(f?: File) {
    if (!f) return;
    setMsg("");
    try {
      const bmp = await createImageBitmap(f);
      const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
      const wc = work.current!;
      wc.width = Math.round(bmp.width * k); wc.height = Math.round(bmp.height * k);
      const ctx = wc.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(bmp, 0, 0, wc.width, wc.height);
      const d = detectCard(imageDataToGray(ctx.getImageData(0, 0, wc.width, wc.height)), wc.width, wc.height);
      if (!d?.decoded) { setMsg("Couldn't read a card in that photo. Get the whole back of the card in, flat, no glare."); return; }
      stopCam();
      setDims({ w: wc.width, h: wc.height });
      const snap = document.createElement("canvas");
      snap.width = wc.width; snap.height = wc.height;
      snap.getContext("2d")!.drawImage(wc, 0, 0);
      reveal(d, snap);
    } catch { setMsg("Couldn't open that image."); }
  }

  function reset() {
    stopReveal.current(); stopCam();
    setResult(null); setPhase("idle"); setCopied(false); target.current = null; shown.current = null;
  }

  return (
    <div className="space-y-6">
      <canvas ref={work} className="hidden" />
      <div className="relative w-full overflow-hidden rounded-3xl bg-white/[0.03] ring-1 ring-white/10" style={{ aspectRatio: phase === "idle" ? "4 / 3" : `${dims.w} / ${dims.h}` }}>
        <video ref={videoRef} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${phase === "live" ? "" : "invisible"}`} />
        <canvas ref={overlay} className={`absolute inset-0 h-full w-full ${phase === "idle" ? "hidden" : ""}`} />
        {phase === "idle" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5">
            <button className="btn" onClick={startCam}>Open camera</button>
            <label className="cursor-pointer text-xs text-white/35 underline">
              or upload a photo
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          </div>
        )}
        {phase === "live" && <p className="pointer-events-none absolute inset-x-0 bottom-4 text-center text-xs text-white/70 drop-shadow">Show the whole back of the card</p>}
      </div>

      {msg && <p className="text-sm text-amber-200/90">{msg}</p>}

      {phase === "live" && <button className="btn-ghost w-full" onClick={reset}>Cancel</button>}

      {phase === "done" && result && (
        <div className="space-y-4">
          <p className="text-center font-mono text-xs text-white/45">{result.address}</p>
          <div className="flex gap-3">
            <button className="btn flex-1" onClick={async () => { if (await copy(result.phrase)) setCopied(true); }}>{copied ? "Copied" : "Copy phrase"}</button>
            <button className="btn-ghost flex-1" onClick={reset}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}
