import { useCallback, useEffect, useRef, useState } from "react";
import { detectCard, imageDataToGray, type Detection, type Pt } from "../lib/ring";
import { addressOf } from "../lib/mnemonic";
import { drawLive, playReveal } from "../lib/reveal";
import { loadCardFonts } from "../lib/cardDraw";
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

  useEffect(() => { void loadCardFonts(); return () => { stopCam(); stopReveal.current(); }; }, [stopCam]);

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
      setMsg(window.isSecureContext ? "Couldn't open the camera. You can upload a photo instead." : "The camera needs HTTPS. Open the published address, or upload a photo.");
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
      if (!d?.decoded) { setMsg("Couldn't read a card in that photo. Get the whole back of the card in, flat, with no glare."); return; }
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
    <div className="mx-auto max-w-3xl pt-4 lg:pt-10">
      <span className="inline-flex rounded-full bg-mist px-4 py-1.5 text-sm font-semibold">Get your words back</span>
      <h1 className="mt-5 text-[46px] font-extrabold leading-[0.96] tracking-[-0.045em] sm:text-[68px]">Scan your card.</h1>
      <p className="mt-5 max-w-lg text-lg leading-relaxed text-slate">
        Hold the back of your card up to the camera, with all four corner circles in view. Your words appear on screen.
      </p>

      <canvas ref={work} className="hidden" />
      <div
        className="relative mt-8 w-full overflow-hidden rounded-[32px] bg-card"
        style={{ aspectRatio: phase === "idle" ? "4 / 3" : `${dims.w} / ${dims.h}` }}
      >
        <video ref={videoRef} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${phase === "live" ? "" : "invisible"}`} />
        <canvas ref={overlay} className={`absolute inset-0 h-full w-full ${phase === "idle" ? "hidden" : ""}`} />
        {phase === "idle" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 text-center">
            <button className="rounded-full bg-white px-8 py-4 text-base font-semibold text-ink transition hover:bg-mist active:scale-[.98]" onClick={startCam}>Open camera</button>
            <label className="cursor-pointer text-sm font-semibold text-white/60 underline">
              or upload a photo
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          </div>
        )}
        {phase === "live" && <p className="pointer-events-none absolute inset-x-0 bottom-5 text-center text-sm font-semibold text-white/80 drop-shadow">Show the whole back of the card</p>}
      </div>

      {msg && <p className="mt-4 rounded-2xl bg-mist p-4 text-[15px] font-medium">{msg}</p>}
      {phase === "live" && <button className="btn-soft mt-4 w-full" onClick={reset}>Cancel</button>}

      {phase === "done" && result && (
        <div className="mt-6 space-y-4 rounded-[28px] bg-mist p-5 sm:p-6">
          <p className="eyebrow">Wallet</p>
          <p className="break-all font-mono text-sm font-medium">{result.address}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button className="btn flex-1" onClick={async () => { if (await copy(result.phrase)) setCopied(true); }}>{copied ? "Copied" : "Copy phrase"}</button>
            <button className="btn-soft !bg-white flex-1" onClick={reset}>Done</button>
          </div>
          <p className="text-sm text-slate">Anyone who sees these words controls the wallet. Press Done when you've finished and the screen is cleared.</p>
        </div>
      )}

      {phase === "idle" && (
        <ul className="mt-6 space-y-2 text-[15px] text-slate">
          <li>Hold it 15–25 cm away, flat, in even light.</li>
          <li>Tilt and rotation are fine. A smudge or two is fine too.</li>
          <li>The camera is read on your device. Nothing is sent anywhere.</li>
        </ul>
      )}
    </div>
  );
}
