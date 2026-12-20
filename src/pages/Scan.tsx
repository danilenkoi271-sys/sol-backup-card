import { useCallback, useEffect, useRef, useState } from "react";
import { decodeGray, imageDataToGray } from "../lib/dots";
import { decryptSeed } from "../lib/crypto";
import { Wallet, getBalanceSol, walletFromSeed } from "../lib/solana";
import { copy } from "../lib/util";

type Phase = "scan" | "captured" | "open";

export default function Scan() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const workRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timer = useRef<number>(0);
  const busyRef = useRef(false);

  const [phase, setPhase] = useState<Phase>("scan");
  const [camOn, setCamOn] = useState(false);
  const [camError, setCamError] = useState("");
  const [fileMsg, setFileMsg] = useState("");
  const [payload, setPayload] = useState<Uint8Array | null>(null);
  const [pass, setPass] = useState("");
  const [working, setWorking] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [reveal, setReveal] = useState(false);
  const [balance, setBalance] = useState("");
  const [copied, setCopied] = useState("");

  const stopCam = useCallback(() => {
    window.clearInterval(timer.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOn(false);
  }, []);

  useEffect(() => stopCam, [stopCam]);

  const onFound = useCallback((p: Uint8Array) => {
    stopCam();
    setPayload(p);
    setPhase("captured");
    if (navigator.vibrate) navigator.vibrate(60);
  }, [stopCam]);

  async function startCam() {
    setCamError(""); setFileMsg("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      const v = videoRef.current!;
      v.srcObject = stream;
      await v.play();
      setCamOn(true);
      timer.current = window.setInterval(() => {
        if (busyRef.current || !v.videoWidth) return;
        busyRef.current = true;
        try {
          const c = workRef.current!;
          c.width = v.videoWidth; c.height = v.videoHeight;
          const ctx = c.getContext("2d", { willReadFrequently: true })!;
          ctx.drawImage(v, 0, 0);
          const img = ctx.getImageData(0, 0, c.width, c.height);
          const got = decodeGray(imageDataToGray(img), c.width, c.height);
          if (got) onFound(got);
        } finally { busyRef.current = false; }
      }, 350);
    } catch (e) {
      setCamError(
        window.isSecureContext
          ? "Couldn't open the camera (permission denied?). You can upload a photo of the card instead."
          : "Camera needs HTTPS. Open the published site address, or upload a photo instead.",
      );
      void e;
    }
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    setFileMsg("Reading…");
    try {
      const bmp = await createImageBitmap(f);
      const c = workRef.current!;
      const scale = Math.min(1, 2600 / Math.max(bmp.width, bmp.height));
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      const got = decodeGray(imageDataToGray(ctx.getImageData(0, 0, c.width, c.height)), c.width, c.height);
      if (got) { setFileMsg(""); onFound(got); }
      else setFileMsg("No dot panel found. Make the four big corner dots visible, fill the frame, avoid glare, and try again.");
    } catch {
      setFileMsg("Couldn't open that image.");
    }
  }

  async function unlock() {
    if (!payload) return;
    setWorking(true); setWrong(false);
    const seed = await decryptSeed(payload, pass);
    setWorking(false);
    if (!seed) { setWrong(true); return; }
    setWallet(walletFromSeed(seed));
    setPhase("open");
    setPass("");
  }

  function again() {
    setPayload(null); setWallet(null); setPass(""); setReveal(false); setBalance(""); setWrong(false); setPhase("scan");
  }

  async function check() {
    if (!wallet) return;
    setBalance("checking…");
    const b = await getBalanceSol(wallet.address);
    setBalance(b === null ? "couldn't reach the public RPC — look the address up on a block explorer" : `${b} SOL`);
  }
  const doCopy = async (k: string, t: string) => { if (await copy(t)) { setCopied(k); setTimeout(() => setCopied(""), 1500); } };

  return (
    <div className="mx-auto max-w-xl space-y-6 pt-4">
      <div>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Read your <span className="sol-text">backup card</span>.</h1>
        <p className="mt-3 text-white/60">Point the camera at the dot panel on the back of the card. The dots are only the encrypted key — you'll need your passphrase to open it.</p>
      </div>

      <canvas ref={workRef} className="hidden" />

      {phase === "scan" && (
        <div className="panel space-y-4">
          <div className="relative overflow-hidden rounded-xl bg-black/60" style={{ aspectRatio: "4 / 3" }}>
            <video ref={videoRef} playsInline muted className={`h-full w-full object-cover ${camOn ? "" : "invisible"}`} />
            {!camOn && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <div className="grid grid-cols-6 gap-1.5 opacity-60">
                  {Array.from({ length: 36 }, (_, i) => <span key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: (i * 7) % 5 < 2 ? "#14F195" : "rgba(160,130,255,.25)" }} />)}
                </div>
                <button className="sol-btn" onClick={startCam}>Open camera</button>
              </div>
            )}
            {camOn && (
              <>
                <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-dashed border-sol-green/60" />
                <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs font-medium text-white/90 drop-shadow">Fit all four big corner dots in the frame</p>
              </>
            )}
          </div>
          {camError && <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-200">{camError}</p>}
          <div className="flex flex-wrap items-center gap-3">
            {camOn && <button className="ghost-btn" onClick={stopCam}>Stop camera</button>}
            <label className="ghost-btn cursor-pointer">
              Upload a photo instead
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          </div>
          {fileMsg && <p className="text-sm text-white/60">{fileMsg}</p>}
          <ul className="list-disc space-y-1 pl-5 text-xs text-white/45">
            <li>Hold the phone 15–25 cm away, card flat, steady light, no glare on the print.</li>
            <li>Tilt and rotation are fine. A smudge or two is fine too — the dots carry error correction.</li>
            <li>Nothing leaves your device: the camera feed is read right here.</li>
          </ul>
        </div>
      )}

      {phase === "captured" && (
        <div className="panel space-y-4">
          <p className="rounded-lg bg-sol-green/10 p-3 text-sm text-sol-green">✓ Dots captured and verified. Now unlock them.</p>
          <div>
            <label className="label">Passphrase</label>
            <input className="field font-mono" type="password" autoFocus value={pass} onChange={(e) => { setPass(e.target.value); setWrong(false); }} onKeyDown={(e) => e.key === "Enter" && pass && unlock()} placeholder="the one you set when making the card" autoComplete="off" />
            {wrong && <p className="mt-2 text-sm text-red-300">That passphrase doesn't open this card. It's case-sensitive.</p>}
          </div>
          <div className="flex gap-2">
            <button className="sol-btn flex-1" disabled={!pass || working} onClick={unlock}>{working ? "Decrypting…" : "Unlock"}</button>
            <button className="ghost-btn" onClick={again}>Rescan</button>
          </div>
        </div>
      )}

      {phase === "open" && wallet && (
        <div className="panel space-y-4">
          <div>
            <span className="label">Wallet address</span>
            <p className="break-all font-mono text-sm">{wallet.address}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button className="ghost-btn" onClick={() => doCopy("a", wallet.address)}>{copied === "a" ? "Copied" : "Copy address"}</button>
              <button className="ghost-btn" onClick={check}>Check balance</button>
              {balance && <span className="text-sm text-sol-green">{balance}</span>}
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <span className="label !mb-0">Secret key</span>
              <button className="ghost-btn" onClick={() => setReveal((r) => !r)}>{reveal ? "Hide" : "Reveal"}</button>
            </div>
            <p className={`mt-2 break-all font-mono text-xs transition ${reveal ? "" : "select-none blur-sm"}`}>{wallet.secretBase58}</p>
            {reveal && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button className="ghost-btn" onClick={() => doCopy("b", wallet.secretBase58)}>{copied === "b" ? "Copied" : "Copy (Phantom / Solflare)"}</button>
                <button className="ghost-btn" onClick={() => doCopy("j", wallet.secretJson)}>{copied === "j" ? "Copied" : "Copy (CLI JSON)"}</button>
              </div>
            )}
            <p className="mt-3 text-xs text-white/45">In Phantom: Add wallet → Import private key → paste. Anyone who sees this key controls the funds, so close this page when you're done.</p>
          </div>
          <button className="ghost-btn" onClick={again}>Done — clear everything</button>
        </div>
      )}
    </div>
  );
}
