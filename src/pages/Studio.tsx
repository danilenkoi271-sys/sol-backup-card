import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Link } from "react-router-dom";
import { encryptSeed, decryptSeed, generatePassphrase, passphraseStrength } from "../lib/crypto";
import { payloadToCells, decodeGray } from "../lib/dots";
import { CARD_PX_H, CARD_PX_W, CARD_W, CARD_H, canvasToGray, drawBack, drawFront, newCardCanvas } from "../lib/cardDraw";
import { Wallet, getBalanceSol, newWallet, walletFromSecret } from "../lib/solana";
import { copy, downloadCanvas } from "../lib/util";

type Verify = { state: "idle" } | { state: "ok" } | { state: "fail"; why: string };

async function loadFonts() {
  try {
    await Promise.all([
      document.fonts.load('700 20px "Space Grotesk"'),
      document.fonts.load('500 20px "JetBrains Mono"'),
      document.fonts.load('700 20px "JetBrains Mono"'),
    ]);
  } catch { /* fall back to system fonts */ }
}

export default function Studio() {
  const frontRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);

  const [mode, setMode] = useState<"new" | "import">("new");
  const [importText, setImportText] = useState("");
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [saved, setSaved] = useState(false);
  const [siteUrl, setSiteUrl] = useState(() => `${window.location.origin}/scan`);
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [bits, setBits] = useState<Uint8Array | null>(null);
  const [verify, setVerify] = useState<Verify>({ state: "idle" });
  const [flipped, setFlipped] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [addrQr, setAddrQr] = useState("");
  const [balance, setBalance] = useState<string>("");
  const [copied, setCopied] = useState("");

  const strength = passphraseStrength(passphrase);
  const local = /localhost|127\.0\.0\.1|^https?:\/\/[^/]*\.local/.test(siteUrl);

  // live preview: redraw whenever anything visible changes
  const redraw = useCallback(async () => {
    await loadFonts();
    if (frontRef.current) drawFront(frontRef.current, { address: wallet?.address });
    if (backRef.current) await drawBack(backRef.current, { bits, qrUrl: siteUrl || "https://example.com/scan", address: wallet?.address, hint: hint.trim() || undefined });
  }, [wallet, bits, siteUrl, hint]);
  useEffect(() => { void redraw(); }, [redraw]);

  useEffect(() => {
    if (!wallet) { setAddrQr(""); return; }
    QRCode.toDataURL(wallet.address, { margin: 1, width: 220, color: { dark: "#0B0B12", light: "#F4F4F8" } }).then(setAddrQr);
  }, [wallet]);

  async function build() {
    setError(""); setBusy(true); setVerify({ state: "idle" }); setBalance("");
    try {
      let w = wallet;
      if (mode === "import") {
        w = walletFromSecret(importText);
        if (!w) throw new Error("That doesn't look like a valid 64-byte Solana secret key (base58 or JSON array).");
      } else if (!w) {
        w = newWallet();
      }
      const payload = await encryptSeed(w.seed, passphrase);
      const cells = payloadToCells(payload);
      setWallet(w); setBits(cells);

      // self-check: draw → read the pixels back → decode → decrypt
      await loadFonts();
      const probe = newCardCanvas();
      await drawBack(probe, { bits: cells, qrUrl: siteUrl, address: w.address, hint: hint.trim() || undefined });
      const got = decodeGray(canvasToGray(probe), probe.width, probe.height);
      if (!got) { setVerify({ state: "fail", why: "Couldn't read the dot panel back from the rendered card." }); return; }
      const seed = await decryptSeed(got, passphrase);
      const same = seed && seed.length === 32 && seed.every((v, i) => v === w!.seed[i]);
      setVerify(same ? { state: "ok" } : { state: "fail", why: "Decoded, but the decrypted key didn't match." });
      setFlipped(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setWallet(null); setBits(null); setVerify({ state: "idle" }); setShowSecret(false); setSaved(false); setBalance("");
  }

  const canBuild = !busy && strength.ok && saved && (mode === "new" || importText.trim().length > 20) && /^https?:\/\//.test(siteUrl);
  const built = !!(wallet && bits);

  async function check() {
    if (!wallet) return;
    setBalance("checking…");
    const b = await getBalanceSol(wallet.address);
    setBalance(b === null ? "couldn't reach the public RPC — check a block explorer" : `${b} SOL`);
  }
  const doCopy = async (key: string, text: string) => { if (await copy(text)) { setCopied(key); setTimeout(() => setCopied(""), 1500); } };

  const [printImgs, setPrintImgs] = useState<string[]>([]);
  function printCards() {
    if (!frontRef.current || !backRef.current) return;
    setPrintImgs([frontRef.current.toDataURL(), backRef.current.toDataURL()]);
    setTimeout(() => window.print(), 150);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      {/* ───── controls ───── */}
      <section className="space-y-5 print:hidden">
        <div>
          <h1 className="text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
            A paper backup for a <span className="sol-text">SOL wallet</span>.
          </h1>
          <p className="mt-3 max-w-md text-white/60">
            Make a card with an encrypted copy of the key printed as a field of dots. Only this site plus your passphrase can turn the dots back into a wallet.
          </p>
        </div>

        <div className="panel space-y-4">
          <div className="flex gap-2 text-sm">
            {(["new", "import"] as const).map((m) => (
              <button key={m} onClick={() => { setMode(m); reset(); }} className={`rounded-lg px-3 py-1.5 font-medium ${mode === m ? "bg-white/10 text-white" : "text-white/50 hover:text-white"}`}>
                {m === "new" ? "1 · New wallet" : "1 · Use my own"}
              </button>
            ))}
          </div>
          {mode === "new" ? (
            <p className="text-sm text-white/55">A fresh Solana keypair is generated right here in your browser the moment you press <b>Create card</b>.</p>
          ) : (
            <div>
              <label className="label">Secret key (base58 or JSON array)</label>
              <textarea className="field h-24 font-mono text-xs" value={importText} onChange={(e) => { setImportText(e.target.value); reset(); }} placeholder="paste the 64-byte secret key exported from Phantom / Solflare" />
              <p className="mt-1.5 text-xs text-amber-300/80">Prefer a fresh wallet: a key you paste into any web page is a key that page has seen.</p>
            </div>
          )}
        </div>

        <div className="panel space-y-4">
          <div>
            <label className="label">2 · Passphrase</label>
            <div className="flex gap-2">
              <input className="field font-mono" value={passphrase} onChange={(e) => { setPassphrase(e.target.value); setBits(null); setVerify({ state: "idle" }); }} placeholder="long & unguessable" autoComplete="off" spellCheck={false} />
              <button className="ghost-btn shrink-0" onClick={() => { setPassphrase(generatePassphrase()); setBits(null); setVerify({ state: "idle" }); }}>Suggest</button>
            </div>
            <p className={`mt-1.5 text-xs ${strength.ok ? "text-sol-green/80" : "text-amber-300/80"}`}>{passphrase ? strength.label : "The dots are encrypted with this. It is NOT printed on the card."}</p>
          </div>
          <div>
            <label className="label">3 · Decoder site address (goes in the tiny QR)</label>
            <input className="field font-mono text-sm" value={siteUrl} onChange={(e) => { setSiteUrl(e.target.value); }} spellCheck={false} />
            {local && <p className="mt-1.5 text-xs text-amber-300/80">That's a local address. Publish the site first, then put its real address here before printing.</p>}
          </div>
          <div>
            <label className="label">Optional hint on the back (keep it vague)</label>
            <input className="field" value={hint} maxLength={26} onChange={(e) => setHint(e.target.value)} placeholder="e.g. the usual, + year" />
          </div>
          <label className="flex cursor-pointer items-start gap-3 text-sm text-white/70">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-[#14F195]" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            I've stored the passphrase somewhere safe, separate from the card. Without it the card is just pretty dots.
          </label>
          <button className="sol-btn w-full text-lg" disabled={!canBuild} onClick={build}>
            {busy ? "Encrypting…" : built ? "Re-create with a new wallet" : "Create card"}
          </button>
          {built && mode === "new" && <button className="ghost-btn w-full" onClick={reset}>Start over</button>}
          {error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
        </div>
      </section>

      {/* ───── preview ───── */}
      <section className="space-y-5 print:hidden">
        <div className="flip mx-auto w-full max-w-[560px] cursor-pointer" onClick={() => setFlipped((f) => !f)} title="Click to flip">
          <div className={`flip-inner ${flipped ? "is-back" : ""}`} style={{ aspectRatio: `${CARD_W} / ${CARD_H}` }}>
            <div className="flip-face"><canvas ref={frontRef} width={CARD_PX_W} height={CARD_PX_H} className="card-canvas" /></div>
            <div className="flip-face back"><canvas ref={backRef} width={CARD_PX_W} height={CARD_PX_H} className="card-canvas" /></div>
          </div>
        </div>
        <div className="flex justify-center gap-2 text-sm">
          <button className={`rounded-full px-4 py-1.5 ${!flipped ? "bg-white/12 text-white" : "text-white/50"}`} onClick={() => setFlipped(false)}>Front</button>
          <button className={`rounded-full px-4 py-1.5 ${flipped ? "bg-white/12 text-white" : "text-white/50"}`} onClick={() => setFlipped(true)}>Back</button>
        </div>

        {!built ? (
          <p className="text-center text-sm text-white/40">Preview only — the dots are placeholders until you create the card.</p>
        ) : (
          <div className="space-y-4">
            <div className={`rounded-xl border p-3 text-sm ${verify.state === "ok" ? "border-sol-green/30 bg-sol-green/10 text-sol-green" : "border-red-400/30 bg-red-500/10 text-red-300"}`}>
              {verify.state === "ok" ? "✓ Self-check passed: the dots were read back from the rendered card and decrypted to the same key." : verify.state === "fail" ? `✗ Self-check failed: ${verify.why} Don't print this.` : ""}
            </div>

            <div className="flex flex-wrap gap-2">
              <button className="sol-btn" onClick={() => { frontRef.current && downloadCanvas(frontRef.current, "sol-backup-front.png"); }}>Download front</button>
              <button className="sol-btn" onClick={() => { backRef.current && downloadCanvas(backRef.current, "sol-backup-back.png"); }}>Download back</button>
              <button className="ghost-btn" onClick={printCards}>Print at real size</button>
            </div>
            <p className="text-xs text-white/40">PNGs are 300 dpi at credit-card size (85.6 × 54 mm). Print the back with no scaling, then test-scan it with your phone before you trust it.</p>

            <div className="panel space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-widest text-white/60">Put the SOL in</h3>
              <div className="flex items-center gap-4">
                {addrQr && <img src={addrQr} alt="address QR" className="h-24 w-24 rounded-lg" />}
                <div className="min-w-0 flex-1">
                  <p className="break-all font-mono text-sm text-white/90">{wallet!.address}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button className="ghost-btn" onClick={() => doCopy("addr", wallet!.address)}>{copied === "addr" ? "Copied" : "Copy address"}</button>
                    <button className="ghost-btn" onClick={check}>Check balance</button>
                  </div>
                  {balance && <p className="mt-2 text-sm text-sol-green">{balance}</p>}
                </div>
              </div>
              <p className="text-xs text-white/45">Send SOL to this address from any wallet or exchange. Send a tiny amount first, then run the card through <Link className="underline" to="/scan">Read a card</Link> and import the key into a wallet app once to prove the backup works. Only then send the real amount.</p>
            </div>

            <div className="panel space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-widest text-white/60">Plain secret key (this screen only)</h3>
                <button className="ghost-btn" onClick={() => setShowSecret((s) => !s)}>{showSecret ? "Hide" : "Reveal"}</button>
              </div>
              <p className={`break-all font-mono text-xs transition ${showSecret ? "text-white/85" : "select-none text-white/85 blur-sm"}`}>{wallet!.secretBase58}</p>
              {showSecret && <button className="ghost-btn" onClick={() => doCopy("sk", wallet!.secretBase58)}>{copied === "sk" ? "Copied" : "Copy"}</button>}
              <p className="text-xs text-white/40">Anyone with this can empty the wallet. It's not stored anywhere — refresh and it's gone. The card is your backup.</p>
            </div>
          </div>
        )}
      </section>

      {/* print sheet */}
      <div className="hidden print:block lg:col-span-2">
        {printImgs.map((src, i) => (
          <img key={i} src={src} alt="" style={{ width: "85.6mm", height: "53.98mm", margin: "0 0 8mm", borderRadius: "3mm", display: "block" }} />
        ))}
      </div>
    </div>
  );
}
