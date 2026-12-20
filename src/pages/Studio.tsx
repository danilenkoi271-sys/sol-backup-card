import { useEffect, useMemo, useRef, useState } from "react";
import { CARD_H, CARD_W, CARD_PX_H, CARD_PX_W, STYLES, canvasToGray, drawBack, drawFront, newCardCanvas, type CardStyle } from "../lib/cardDraw";
import { detectCard, encodeCard } from "../lib/ring";
import { addressOf, isValidPhrase, newPhrase, normalizePhrase, type PathCode } from "../lib/mnemonic";
import { downloadCanvas } from "../lib/util";

const DEMO = encodeCard({ phrase: "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about", path: 0 });

async function loadFonts() {
  try {
    await Promise.all([document.fonts.load('500 20px "Space Grotesk"'), document.fonts.load('500 20px "JetBrains Mono"'), document.fonts.load('800 20px "Figtree"')]);
  } catch { /* system fonts */ }
}

export default function Studio() {
  const front = useRef<HTMLCanvasElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const [phrase, setPhrase] = useState("");
  const [path, setPath] = useState<PathCode>(0);
  const [style, setStyle] = useState<CardStyle>("paper");
  const [madeBits, setMadeBits] = useState<Uint8Array | null>(null);
  const [made, setMade] = useState<{ address: string; ok: boolean; words: number } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const words = normalizePhrase(phrase).split(" ").filter(Boolean).length;
  const valid = isValidPhrase(phrase);
  const address = valid ? addressOf(phrase, path) : "";
  // the pattern is computed from the phrase: it redraws as you type, and is final once the phrase is valid
  const live = useMemo(() => (valid ? encodeCard({ phrase: normalizePhrase(phrase), path }) : null), [valid, phrase, path]);
  const bits = madeBits ?? live ?? DEMO;

  useEffect(() => {
    let live = true;
    loadFonts().then(() => {
      if (!live) return;
      if (front.current) drawFront(front.current, style, made?.address ?? (valid ? address : undefined));
      if (back.current) drawBack(back.current, { bits });
    });
    return () => { live = false; };
  }, [bits, style, made, valid, address]);

  async function make() {
    setError(""); setBusy(true);
    try {
      await loadFonts();
      const b = encodeCard({ phrase: normalizePhrase(phrase), path });
      const probe = newCardCanvas();
      drawBack(probe, { bits: b });
      const d = detectCard(canvasToGray(probe), probe.width, probe.height);
      const ok = !!d?.decoded && d.card!.phrase === normalizePhrase(phrase) && d.card!.path === path;
      setMadeBits(b);
      setMade({ address, ok, words });
      setFlipped(true);
      setPhrase(""); // the phrase doesn't stay on this page
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-10">
      <div className="flip mx-auto w-full cursor-pointer" onClick={() => setFlipped((f) => !f)}>
        <div className={`flip-inner ${flipped ? "is-back" : ""}`} style={{ aspectRatio: `${CARD_W} / ${CARD_H}` }}>
          <div className="flip-face"><canvas ref={front} width={CARD_PX_W} height={CARD_PX_H} className="card-canvas" /></div>
          <div className="flip-face back"><canvas ref={back} width={CARD_PX_W} height={CARD_PX_H} className="card-canvas" /></div>
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-x-1 gap-y-1">
        {STYLES.map((s) => (
          <button key={s.id} onClick={() => { setStyle(s.id); setFlipped(false); }} className={`rounded-full px-3.5 py-1.5 text-xs transition ${style === s.id ? "bg-white/12 text-white" : "text-white/40 hover:text-white/75"}`}>{s.label}</button>
        ))}
      </div>

      {!made ? (
        <div className="space-y-4">
          <textarea
            className={`field h-28 font-mono text-sm ${phrase && "blur-idle"}`}
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            placeholder="seed phrase — 12 or 24 words"
            autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
          />
          <div className="min-h-[2.5rem] text-sm">
            {valid ? (
              <div className="space-y-1">
                <p className="text-white/70">{words} words · <span className="font-mono text-sol-green">{address.slice(0, 4)}…{address.slice(-4)}</span></p>
                <p className="text-xs text-white/40">
                  Not your wallet's address?{" "}
                  <button className="underline" onClick={() => setPath(path === 0 ? 1 : 0)}>try the {path === 0 ? "older" : "standard"} derivation</button>
                </p>
              </div>
            ) : phrase ? (
              <p className="text-white/40">{words} words{words === 12 || words === 24 ? " — doesn't check out, a word is wrong or misspelled" : " — needs 12 or 24"}</p>
            ) : (
              <button className="text-xs text-white/35 underline" onClick={() => setPhrase(newPhrase())}>or generate a new one</button>
            )}
          </div>
          <button className="btn w-full" disabled={!valid || busy} onClick={make}>{busy ? "…" : "Make card"}</button>
          {error && <p className="text-sm text-red-300">{error}</p>}
        </div>
      ) : (
        <div className="space-y-5">
          <p className={`text-sm ${made.ok ? "text-white/70" : "text-red-300"}`}>
            {made.ok ? "✓ Read back from the card and it matches." : "✗ Self-check failed — don't print this."}{" "}
            <span className="font-mono text-sol-green">{made.address.slice(0, 4)}…{made.address.slice(-4)}</span>
          </p>
          <div className="flex gap-3">
            <button className="btn flex-1" disabled={!made.ok} onClick={() => front.current && downloadCanvas(front.current, "paperwallet-front.png")}>Front</button>
            <button className="btn flex-1" disabled={!made.ok} onClick={() => back.current && downloadCanvas(back.current, "paperwallet-back.png")}>Back</button>
          </div>
          <p className="text-xs leading-relaxed text-white/40">
            300 dpi PNGs, 85.6 × 54 mm. Print the back at 100% with no scaling. The card is the key: whoever holds it, or a clear photo of it, can spend the wallet.
          </p>
          <button className="btn-ghost w-full" onClick={() => { setMade(null); setMadeBits(null); setFlipped(false); }}>Start over</button>
        </div>
      )}
    </div>
  );
}
