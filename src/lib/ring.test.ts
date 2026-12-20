import { describe, it, expect } from "vitest";
import { SLOTS, CODEWORD_LEN, MARKERS_MM, MARKER_R_IN, MARKER_R_OUT, PITCH, LINE_T, CARD_W, CARD_H, encodeCard, detectCard, homography, project, type Pt } from "./ring";
import { newPhrase, addressOf } from "./mnemonic";

it("has room for the codeword", () => { console.log("slots", SLOTS.length); expect(SLOTS.length).toBeGreaterThanOrEqual(CODEWORD_LEN * 8); });

/** software "photo" of the card back: pills for lit slots + ring markers, warped by quad, blurred, noisy */
function photo(bits: Uint8Array, W: number, H: number, quad: Pt[], opts: { blur?: number; noise?: number; table?: number } = {}) {
  const { blur = 1, noise = 12, table = 14 } = opts;
  const toImg = homography(MARKERS_MM, quad)!;
  const toMm = homography(quad, MARKERS_MM)!;
  const img = new Float32Array(W * H).fill(table);
  // dark card area
  if (table !== 14) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = project(toMm, x, y);
    if (u > -2 && v > -2 && u < CARD_W + 2 && v < CARD_H + 2) img[y * W + x] = 14;
  }
  const paint = (cx: number, cy: number, rmm: number, test: (u: number, v: number) => boolean) => {
    const [px, py] = project(toImg, cx, cy);
    const [qx, qy] = project(toImg, cx + rmm, cy);
    const rad = Math.ceil(Math.hypot(qx - px, qy - py) * 1.8) + 4;
    for (let y = Math.max(0, Math.floor(py - rad)); y < Math.min(H, py + rad); y++)
      for (let x = Math.max(0, Math.floor(px - rad)); x < Math.min(W, px + rad); x++) {
        const [u, v] = project(toMm, x, y);
        if (test(u, v)) img[y * W + x] = 215;
      }
  };
  SLOTS.forEach((s, i) => {
    if (!bits[i]) return;
    paint(s.x, s.y, 1, (u, v) => {
      const along = Math.abs((u - s.x) * s.dx + (v - s.y) * s.dy), across = Math.abs(-(u - s.x) * s.dy + (v - s.y) * s.dx);
      return along <= PITCH / 2 && across <= LINE_T / 2;
    });
  });
  MARKERS_MM.forEach(([mx, my]) => paint(mx, my, 2, (u, v) => { const d = Math.hypot(u - mx, v - my); return d < MARKER_R_OUT && d > MARKER_R_IN; }));
  let cur = img;
  for (let b = 0; b < blur; b++) {
    const next = new Float32Array(W * H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      let s = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += cur[(y + dy) * W + x + dx];
      next[y * W + x] = s / 9;
    }
    cur = next;
  }
  const out = new Uint8Array(W * H);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, cur[i] + (Math.random() - 0.5) * 2 * noise));
  return out;
}
function cardQuad(deg: number): Pt[] {
  const w = 940, h = (940 * CARD_H) / CARD_W, a = (deg * Math.PI) / 180;
  const base: Pt[] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  const jit: Pt[] = [[-25, -10], [20, 30], [10, -25], [-15, 20]];
  return base.map(([x, y], i) => {
    const px = x + jit[i][0], py = y + jit[i][1];
    return [650 + px * Math.cos(a) - py * Math.sin(a), 650 + px * Math.sin(a) + py * Math.cos(a)] as Pt;
  });
}

describe("morse ring", () => {
  const phrase24 = "legal winner thank year wave sausage worth useful legal winner thank year wave sausage worth useful legal winner thank year wave sausage worth title";
  for (const [name, phrase] of [["12 words", newPhrase()], ["24 words", phrase24]] as const) {
    it(`reads a skewed, rotated, blurry photo (${name})`, () => {
      const bits = encodeCard({ phrase, path: 0 });
      // card ~940px wide (phone held a little back), any rotation, mild perspective
      for (const deg of [0, 25, 90, 170, 275]) {
        const g = photo(bits, 1300, 1300, cardQuad(deg), { blur: 1, noise: 14 });
        const d = detectCard(g, 1300, 1300);
        expect(d?.decoded, `${name} rotated ${deg}`).toBe(true);
        expect(d!.card!.phrase).toBe(phrase);
      }
    }, 60000);
  }
  it("works with a bright table", () => {
    const phrase = newPhrase();
    const g = photo(encodeCard({ phrase, path: 1 }), 1300, 1300, cardQuad(12), { table: 190 });
    const d = detectCard(g, 1300, 1300);
    expect(d?.card).toEqual({ phrase, path: 1 });
    expect(addressOf(d!.card!.phrase, d!.card!.path)).toBe(addressOf(phrase, 1));
  });
  it("returns null/undecoded for noise", () => {
    const g = new Uint8Array(600 * 600).map(() => Math.random() * 255);
    expect(detectCard(g, 600, 600)?.decoded ?? false).toBe(false);
  });
});
