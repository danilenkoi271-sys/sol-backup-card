import { useEffect, useMemo, useRef, useState } from "react";
import { CARD_H, CARD_W, CARD_PX_H, CARD_PX_W, canvasToGray, drawBack, drawFront, loadCardFonts, newCardCanvas } from "../lib/cardDraw";
import { detectCard, encodeCard } from "../lib/ring";
import { addressOf, isValidPhrase, newPhrase, normalizePhrase, type PathCode } from "../lib/mnemonic";
import { downloadCanvas } from "../lib/util";

const DEMO = encodeCard({ phrase: "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about", path: 0 });

export default function Studio() {
  const front = useRef<HTMLCanvasElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const [phrase, setPhrase] = useState("");
  const [path, setPath] = useState<PathCode>(0);
  const [madeBits, setMadeBits] = useState<Uint8Array | null>(null);
  const [made, setMade] = useState<{ address: string; ok: boolean } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const words = normalizePhrase(phrase).split(" ").filter(Boolean).length;
  const valid = isValidPhrase(phrase);
  const address = valid ? addressOf(phrase, path) : "";
  // the pattern is computed from the phrase: it redraws as you type
  const live = useMemo(() => (valid ? encodeCard({ phrase: normalizePhrase(phrase), path }) : null), [valid, phrase, path]);
  const bits = madeBits ?? live ?? DEMO;

  useEffect(() => {
    let on = true;
    loadCardFonts().then(() => {
      if (!on) return;
      if (front.current) drawFront(front.current);
      if (back.current) drawBack(back.current, { bits });
    });
    return () => { on = false; };
  }, [bits]);

  async function make() {
    setError(""); setBusy(true);
    try {
      await loadCardFonts();
      const p = normalizePhrase(phrase);
      const b = encodeCard({ phrase: p, path });
      const probe = newCardCanvas();
      drawBack(probe, { bits: b });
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

  return (
    <div className="grid items-start gap-10 pt-4 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:pt-10">
      <section className="order-2 lg:order-1">
        <h1 className="text-[44px] font-extrabold leading-[0.98] tracking-[-0.04em] sm:text-[60px]">
          Your seed phrase,<br />on a card.
        </h1>
        <p className="mt-5 max-w-md text-lg leading-relaxed text-slate">
          Type your 12 or 24 words. We turn them into a ring of dashes along the edge of the card. Scan it any time to get them back.
        </p>

        {!made ? (
          <div className="mt-8 space-y-4 rounded-[28px] bg-mist p-5 sm:p-6">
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
            <p className={`text-lg font-semibold ${made.ok ? "" : "text-red-600"}`}>
              {made.ok ? "Your card is ready." : "Self-check failed. Don't print this."}
            </p>
            <p className="text-[15px] leading-relaxed text-slate">
              {made.ok ? "We read the dashes back from the card and they match. " : ""}Wallet <span className="font-mono font-medium text-ink">{made.address.slice(0, 4)}…{made.address.slice(-4)}</span>
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <button className="btn flex-1" disabled={!made.ok} onClick={() => back.current && downloadCanvas(back.current, "paper-card-back.png")}>Download back</button>
              <button className="btn-soft flex-1" onClick={() => front.current && downloadCanvas(front.current, "paper-card-front.png")}>Download front</button>
            </div>
            <p className="text-sm leading-relaxed text-slate">
              300 dpi PNGs, 85.6 × 54 mm. Print the back at 100% with no scaling. The card is the key: whoever holds it, or a clear photo of it, can spend the wallet.
            </p>
            <button className="font-semibold underline" onClick={reset}>Start over</button>
          </div>
        )}
      </section>

      <section className="order-1 lg:sticky lg:top-8 lg:order-2">
        <div className="rounded-[36px] bg-mist px-5 py-10 sm:px-10 sm:py-14">
          <div className="flip mx-auto w-full max-w-[520px] cursor-pointer" onClick={() => setFlipped((f) => !f)}>
            <div className={`flip-inner ${flipped ? "is-back" : ""}`} style={{ aspectRatio: `${CARD_W} / ${CARD_H}` }}>
              <div className="flip-face"><canvas ref={front} width={CARD_PX_W} height={CARD_PX_H} className="card-canvas" /></div>
              <div className="flip-face back"><canvas ref={back} width={CARD_PX_W} height={CARD_PX_H} className="card-canvas" /></div>
            </div>
          </div>
          <div className="mt-8 flex justify-center">
            <div className="seg">
              <button className={!flipped ? "on" : ""} onClick={() => setFlipped(false)}>Front</button>
              <button className={flipped ? "on" : ""} onClick={() => setFlipped(true)}>Back</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
