import { useEffect, useMemo, useRef, useState } from "react";
import { CARD_H, CARD_W, CARD_PX_H, CARD_PX_W, canvasToGray, drawBack, loadCardFonts, loadFrontImage, newCardCanvas } from "../lib/cardDraw";
import { detectCard, encodeCard } from "../lib/ring";
import { addressOf, isValidPhrase, newPhrase, normalizePhrase, type PathCode } from "../lib/mnemonic";
import { downloadCanvas } from "../lib/util";
import CardViewer from "../components/CardViewer";

const DEMO = encodeCard({ phrase: "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about", path: 0 });

const STEPS = [
  { n: "1", t: "Type it in", d: "Enter your 12 or 24 words. They never leave your device." },
  { n: "2", t: "Print the card", d: "The words become a ring of dashes around the edge of the back. Print it on a card." },
  { n: "3", t: "Scan to get them back", d: "Open paperwallet.online, show the whole card to the camera, and your words appear." },
];

export default function Studio() {
  const back = useRef<HTMLCanvasElement>(null);
  const tilt = useRef<HTMLDivElement>(null);
  const [phrase, setPhrase] = useState("");
  const [path, setPath] = useState<PathCode>(0);
  const [madeBits, setMadeBits] = useState<Uint8Array | null>(null);
  const [made, setMade] = useState<{ address: string; ok: boolean } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [viewer, setViewer] = useState<string | null>(null);
  const [printImgs, setPrintImgs] = useState<string[]>([]);

  const words = normalizePhrase(phrase).split(" ").filter(Boolean).length;
  const valid = isValidPhrase(phrase);
  const address = valid ? addressOf(phrase, path) : "";
  // the pattern is computed from the phrase: it redraws as you type
  const live = useMemo(() => (valid ? encodeCard({ phrase: normalizePhrase(phrase), path }) : null), [valid, phrase, path]);
  const bits = madeBits ?? live ?? DEMO;

  useEffect(() => {
    let on = true;
    Promise.all([loadCardFonts(), loadFrontImage()]).then(([, front]) => { if (on && back.current) drawBack(back.current, { bits, front }); });
    return () => { on = false; };
  }, [bits]);

  async function make() {
    setError(""); setBusy(true);
    try {
      const [, front] = await Promise.all([loadCardFonts(), loadFrontImage()]);
      const p = normalizePhrase(phrase);
      const b = encodeCard({ phrase: p, path });
      const probe = newCardCanvas();
      drawBack(probe, { bits: b, front });
      const d = detectCard(canvasToGray(probe), probe.width, probe.height);
      const ok = !!d?.decoded && d.card!.phrase === p && d.card!.path === path;
      setMadeBits(b);
      setMade({ address, ok });
      setFlipped(true);
      setPhrase(""); // the phrase doesn't stay on this page
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function reset() { setMade(null); setMadeBits(null); setFlipped(false); }

  function onMove(e: React.MouseEvent) {
    const el = tilt.current; if (!el) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 12}deg)`;
  }
  function onLeave() { if (tilt.current) tilt.current.style.transform = ""; }

  const backUrl = () => back.current!.toDataURL("image/png");
  function printCards() {
    setPrintImgs(["/card-front.png", backUrl()]);
    setTimeout(() => window.print(), 250);
  }

  return (
    <div>
      <div className="grid items-start gap-10 pt-2 lg:grid-cols-[1fr_1.05fr] lg:gap-14 lg:pt-8 print:hidden">
        <section className="order-2 lg:order-1">
          <span className="inline-flex rounded-full bg-mist px-4 py-1.5 text-sm font-semibold">Physical seed phrase backup</span>
          <h1 className="mt-5 text-[46px] font-extrabold leading-[0.96] tracking-[-0.045em] sm:text-[68px]">
            Your seed phrase, in your pocket.
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-slate">
            Type your words once. We turn them into a card you can print. Scan it any time to get them back.
          </p>

          {!made ? (
            <div id="make" className="mt-8 space-y-4 rounded-[28px] bg-mist p-5 sm:p-6">
              <label className="eyebrow">Seed phrase</label>
              <textarea
                className={`field h-32 font-medium ${phrase && "blur-idle"}`}
                value={phrase}
                onChange={(e) => setPhrase(e.target.value)}
                placeholder="12 or 24 words"
                autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
              />
              <div className="min-h-[3rem] text-[15px]">
                {valid ? (
                  <div className="space-y-1">
                    <p className="font-semibold">{words} words <span className="text-slate">·</span> <span className="font-mono text-[#0a8f5b]">{address.slice(0, 4)}…{address.slice(-4)}</span></p>
                    <p className="text-sm text-slate">
                      Not the address in your wallet?{" "}
                      <button className="font-semibold text-ink underline" onClick={() => setPath(path === 0 ? 1 : 0)}>Try the {path === 0 ? "older" : "standard"} path</button>
                    </p>
                  </div>
                ) : phrase ? (
                  <p className="text-slate">{words} words{words === 12 || words === 24 ? ". That doesn't check out. A word is wrong or misspelled." : ". Needs 12 or 24."}</p>
                ) : (
                  <button className="font-semibold text-ink underline" onClick={() => setPhrase(newPhrase())}>Generate a new one</button>
                )}
              </div>
              <button className="btn w-full" disabled={!valid || busy} onClick={make}>{busy ? "Making…" : "Make my card"}</button>
              {error && <p className="text-sm font-medium text-red-600">{error}</p>}
            </div>
          ) : (
            <div className="mt-8 space-y-5 rounded-[28px] bg-mist p-5 sm:p-6">
              <p className={`text-xl font-bold ${made.ok ? "" : "text-red-600"}`}>
                {made.ok ? "Your card is ready." : "Self-check failed. Don't print this."}
              </p>
              <p className="text-[15px] leading-relaxed text-slate">
                {made.ok ? "We read the dashes back from the card and they match. " : ""}Wallet <span className="font-mono font-medium text-ink">{made.address.slice(0, 4)}…{made.address.slice(-4)}</span>
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <button className="btn flex-1" disabled={!made.ok} onClick={() => setViewer(backUrl())}>View card</button>
                <button className="btn-soft !bg-white flex-1" disabled={!made.ok} onClick={printCards}>Print</button>
              </div>
              <p className="text-sm leading-relaxed text-slate">
                Print the back at 100% with no scaling (85.6 × 54 mm). The card is the key: whoever holds it, or a clear photo of it, can spend the wallet.
              </p>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
                <button className="underline" onClick={() => back.current && downloadCanvas(back.current, "paper-card-back.png")}>Save back (PNG)</button>
                <a className="underline" href="/card-front.png" download="paper-card-front.png">Save front (PNG)</a>
                <button className="underline" onClick={reset}>Start over</button>
              </div>
            </div>
          )}
        </section>

        <section className="order-1 lg:sticky lg:top-6 lg:order-2">
          <div
            className="rounded-[36px] bg-mist px-5 py-10 sm:px-10 sm:py-16"
            style={{ backgroundImage: "radial-gradient(520px 320px at 50% 30%, #ffffff, rgba(244,244,244,0))" }}
            onMouseMove={onMove} onMouseLeave={onLeave}
          >
            <div className="mx-auto w-full max-w-[540px]" style={{ perspective: 1600 }}>
              <div ref={tilt} className="tilt">
                <div className="floaty">
                  <div className="flip cursor-pointer" onClick={() => setFlipped((f) => !f)}>
                    <div className={`flip-inner ${flipped ? "is-back" : ""}`} style={{ aspectRatio: `${CARD_W} / ${CARD_H}` }}>
                      <div className="flip-face"><img src="/card-front.png" alt="Front of the card" className="card-img" /></div>
                      <div className="flip-face back"><canvas ref={back} width={CARD_PX_W} height={CARD_PX_H} className="card-canvas" /></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
              <div className="seg">
                <button className={!flipped ? "on" : ""} onClick={() => setFlipped(false)}>Front</button>
                <button className={flipped ? "on" : ""} onClick={() => setFlipped(true)}>Back</button>
              </div>
              <button className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold shadow-sm transition hover:bg-ink hover:text-white" onClick={() => setViewer(backUrl())}>View full size</button>
            </div>
          </div>
        </section>
      </div>

      <section className="mt-24 print:hidden">
        <h2 className="text-4xl font-extrabold tracking-[-0.04em] sm:text-6xl">How it works</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n} className="flex min-h-[300px] flex-col justify-between rounded-[32px] bg-mist p-8">
              <span className="text-7xl font-extrabold leading-none tracking-[-0.05em]">{s.n}</span>
              <div>
                <h3 className="text-2xl font-bold tracking-tight">{s.t}</h3>
                <p className="mt-2 leading-relaxed text-slate">{s.d}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-[36px] bg-card p-8 text-white sm:p-14">
          <h3 className="text-4xl font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-6xl">The card is<br />the key.</h3>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/60">
            There's no password and no account. Keep your card somewhere safe: whoever holds it, or a clear photo of it, can open the wallet.
          </p>
        </div>
      </section>

      {viewer && <CardViewer backUrl={viewer} startOnBack={flipped} onClose={() => setViewer(null)} />}

      <div className="hidden print:block">
        {printImgs.map((src, i) => (
          <img key={i} src={src} alt="" style={{ width: "85.6mm", height: "53.98mm", margin: "0 0 8mm", display: "block" }} />
        ))}
      </div>
    </div>
  );
}
