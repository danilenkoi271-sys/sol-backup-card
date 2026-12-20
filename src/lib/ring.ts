// The "morse ring": two thin tracks of dashes and dots run around the edge of the card back.
// Each track is a raster of 0.8 mm slots (lit = 1, dark = 0); runs of lit slots read as dots/dashes.
// Four ring-shaped fiducials in the corners let the camera un-skew the whole card.
// The payload is the seed phrase's entropy in the clear (no passphrase) + Reed–Solomon parity.

import { rsEncode, rsDecode } from "./rs";
import { entropyToPhrase, phraseToEntropy, type PathCode } from "./mnemonic";

export const CARD_W = 85.6;
export const CARD_H = 53.98;

export const MARKER_INSET = 5; // marker centre, mm from each edge
export const MARKER_R_OUT = 1.7;
export const MARKER_R_IN = 0.85;
export const MARKERS_MM: Pt[] = [
  [MARKER_INSET, MARKER_INSET],
  [CARD_W - MARKER_INSET, MARKER_INSET],
  [CARD_W - MARKER_INSET, CARD_H - MARKER_INSET],
  [MARKER_INSET, CARD_H - MARKER_INSET],
];

export const PITCH = 0.8; // mm per slot
export const LINE_T = 0.5; // line thickness, mm
export const TRACK_INSETS = [2.2, 3.5]; // mm from the card edge
const CLEAR = 7.8; // tracks stay this far from the corners (markers live there)

export const MAGIC = 0x53;
export const NSYM = 28;
export const DATA_LEN = 35; // magic | words | path | 32 bytes entropy
export const CODEWORD_LEN = DATA_LEN + NSYM; // 63 bytes = 504 bits

export type Pt = [number, number];
export interface Slot { x: number; y: number; dx: number; dy: number; seg: number; a: number } // a = 0..1 position around the card

function buildSlots(): Slot[] {
  const out: Slot[] = [];
  const cx = CARD_W / 2, cy = CARD_H / 2;
  TRACK_INSETS.forEach((d, t) => {
    const segs: [Pt, Pt][] = [
      [[CLEAR, d], [CARD_W - CLEAR, d]],
      [[CARD_W - d, CLEAR], [CARD_W - d, CARD_H - CLEAR]],
      [[CARD_W - CLEAR, CARD_H - d], [CLEAR, CARD_H - d]],
      [[d, CARD_H - CLEAR], [d, CLEAR]],
    ];
    segs.forEach(([s, e], si) => {
      const len = Math.hypot(e[0] - s[0], e[1] - s[1]);
      const n = Math.floor(len / PITCH);
      const off = (len - n * PITCH) / 2;
      const ux = (e[0] - s[0]) / len, uy = (e[1] - s[1]) / len;
      for (let i = 0; i < n; i++) {
        const p = off + (i + 0.5) * PITCH;
        const x = s[0] + ux * p, y = s[1] + uy * p;
        let a = Math.atan2(x - cx, -(y - cy)) / (2 * Math.PI); // clockwise from 12 o'clock
        if (a < 0) a += 1;
        out.push({ x, y, dx: ux, dy: uy, seg: t * 4 + si, a });
      }
    });
  });
  return out;
}
export const SLOTS: Slot[] = buildSlots();

// ───────────── payload ↔ bits ─────────────

export interface CardData { phrase: string; path: PathCode }

export function encodeCard({ phrase, path }: CardData): Uint8Array {
  const ent = phraseToEntropy(phrase);
  const data = new Uint8Array(DATA_LEN);
  data[0] = MAGIC;
  data[1] = ent.length === 16 ? 12 : 24;
  data[2] = path;
  data.set(ent, 3);
  const cw = rsEncode(data, NSYM);
  const bits = new Uint8Array(SLOTS.length);
  for (let i = 0; i < cw.length * 8; i++) bits[i] = (cw[i >> 3] >> (7 - (i & 7))) & 1;
  let s = 0x9e3779b9; // filler for the few spare slots
  for (let i = cw.length * 8; i < bits.length; i++) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    bits[i] = s & 1;
  }
  return bits;
}

export function decodeBits(bits: ArrayLike<number>): CardData | null {
  const cw = new Uint8Array(CODEWORD_LEN);
  for (let i = 0; i < CODEWORD_LEN * 8; i++) if (bits[i]) cw[i >> 3] |= 1 << (7 - (i & 7));
  const fixed = rsDecode(cw, NSYM);
  if (!fixed) return null;
  const d = fixed.slice(0, DATA_LEN);
  if (d[0] !== MAGIC || (d[1] !== 12 && d[1] !== 24) || (d[2] !== 0 && d[2] !== 1)) return null;
  const n = d[1] === 12 ? 16 : 32;
  for (let i = 3 + n; i < DATA_LEN; i++) if (d[i] !== 0) return null;
  try {
    return { phrase: entropyToPhrase(d.slice(3, 3 + n)), path: d[2] as PathCode };
  } catch {
    return null;
  }
}

/** lit runs (dots/dashes) as card-space segments, never joined across a corner gap */
export interface Run { a: Pt; b: Pt; mid: number; slots: number }
export function runsOf(bits: ArrayLike<number>): Run[] {
  const runs: Run[] = [];
  let i = 0;
  while (i < SLOTS.length) {
    if (!bits[i]) { i++; continue; }
    let j = i;
    while (j + 1 < SLOTS.length && bits[j + 1] && SLOTS[j + 1].seg === SLOTS[i].seg) j++;
    const s = SLOTS[i], e = SLOTS[j];
    runs.push({
      a: [s.x - s.dx * PITCH / 2, s.y - s.dy * PITCH / 2],
      b: [e.x + e.dx * PITCH / 2, e.y + e.dy * PITCH / 2],
      mid: (s.a + e.a) / 2,
      slots: j - i + 1,
    });
    i = j + 1;
  }
  return runs;
}

// ───────────── vision ─────────────

export function homography(src: Pt[], dst: Pt[]): number[] | null {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
    }
  }
  return [...A.map((row, i) => row[8] / row[i]), 1];
}

export function project(h: number[], x: number, y: number): Pt {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}

function otsu(gray: Uint8Array): number {
  const hist = new Float64Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, thr = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const between = wB * wF * (sumB / wB - (sum - sumB) / wF) ** 2;
    if (between > best) { best = between; thr = t; }
  }
  return thr;
}

function downscale(gray: Uint8Array | Uint8ClampedArray, w: number, h: number, maxDim: number) {
  const k = Math.max(w, h) / maxDim;
  if (k <= 1) return { g: Uint8Array.from(gray), w, h, k: 1 };
  const nw = Math.floor(w / k), nh = Math.floor(h / k);
  const out = new Uint8Array(nw * nh);
  for (let y = 0; y < nh; y++) {
    const y0 = Math.floor(y * k), y1 = Math.max(y0 + 1, Math.floor((y + 1) * k));
    for (let x = 0; x < nw; x++) {
      const x0 = Math.floor(x * k), x1 = Math.max(x0 + 1, Math.floor((x + 1) * k));
      let s = 0, c = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { s += gray[yy * w + xx]; c++; }
      out[y * nw + x] = s / c;
    }
  }
  return { g: out, w: nw, h: nh, k };
}

function adaptiveMask(g: Uint8Array, w: number, h: number): Uint8Array {
  const win = Math.max(31, Math.round(Math.min(w, h) / 10)) | 1;
  const r = win >> 1;
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += g[y * w + x];
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + row;
    }
  }
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const sum = integral[y1 * (w + 1) + x1] - integral[y0 * (w + 1) + x1] - integral[y1 * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
      m[y * w + x] = g[y * w + x] > sum / ((x1 - x0) * (y1 - y0)) + 22 ? 1 : 0;
    }
  }
  return m;
}

function globalMask(g: Uint8Array, thr: number): Uint8Array {
  const m = new Uint8Array(g.length);
  for (let i = 0; i < g.length; i++) m[i] = g[i] > thr ? 1 : 0;
  return m;
}

interface Blob { area: number; cx: number; cy: number; bw: number; bh: number }

function findBlobs(m: Uint8Array, w: number, h: number): Blob[] {
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  const blobs: Blob[] = [];
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !m[start]) continue;
    let sp = 0, area = 0, sx = 0, sy = 0, minX = w, maxX = 0, minY = h, maxY = 0;
    stack[sp++] = start;
    seen[start] = 1;
    while (sp) {
      const p = stack[--sp];
      const x = p % w, y = (p / w) | 0;
      area++; sx += x; sy += y;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (x > 0 && !seen[p - 1] && m[p - 1]) { seen[p - 1] = 1; stack[sp++] = p - 1; }
      if (x < w - 1 && !seen[p + 1] && m[p + 1]) { seen[p + 1] = 1; stack[sp++] = p + 1; }
      if (y > 0 && !seen[p - w] && m[p - w]) { seen[p - w] = 1; stack[sp++] = p - w; }
      if (y < h - 1 && !seen[p + w] && m[p + w]) { seen[p + w] = 1; stack[sp++] = p + w; }
    }
    if (area >= 12) blobs.push({ area, cx: sx / area, cy: sy / area, bw: maxX - minX + 1, bh: maxY - minY + 1 });
  }
  return blobs;
}

function bilinear(g: Uint8Array, w: number, h: number, x: number, y: number) {
  if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) return -1;
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
  const i = y0 * w + x0;
  return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy;
}

function sampleSlots(g: Uint8Array, w: number, h: number, H: number[]): Uint8Array | null {
  const vals = new Float64Array(SLOTS.length);
  const offs = [-0.22, 0, 0.22];
  for (let i = 0; i < SLOTS.length; i++) {
    const s = SLOTS[i];
    let sum = 0;
    for (const o of offs) {
      const [px, py] = project(H, s.x + s.dx * o, s.y + s.dy * o);
      const v = bilinear(g, w, h, px, py);
      if (v < 0) return null;
      sum += v;
    }
    vals[i] = sum / offs.length;
  }
  let lo = Infinity, hi = -Infinity;
  for (const v of vals) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (hi - lo < 30) return null;
  let t = (lo + hi) / 2;
  for (let it = 0; it < 12; it++) {
    let a = 0, ac = 0, b = 0, bc = 0;
    for (const v of vals) { if (v > t) { b += v; bc++; } else { a += v; ac++; } }
    if (!ac || !bc) return null;
    t = (a / ac + b / bc) / 2;
  }
  return Uint8Array.from(vals, (v) => (v > t ? 1 : 0));
}

export interface Detection {
  /** the four fiducials in image pixels, always TL,TR,BR,BL of the card once decoded */
  quad: Pt[];
  decoded: boolean;
  card?: CardData;
  bits?: Uint8Array;
  /** card-mm → image-px (full resolution), only when decoded */
  H?: number[];
}

/** Look for the card in a grayscale frame. Returns null when nothing card-like is in view. */
export function detectCard(gray: Uint8Array | Uint8ClampedArray, width: number, height: number): Detection | null {
  const { g, w, h, k } = downscale(gray, width, height, 1280);
  let located: Detection | null = null;
  for (const mask of [adaptiveMask(g, w, h), globalMask(g, otsu(g))]) {
    const r = fromMask(g, w, h, k, mask);
    if (r?.decoded) return r;
    if (r && !located) located = r;
  }
  return located;
}

function fromMask(g: Uint8Array, w: number, h: number, k: number, mask: Uint8Array): Detection | null {
  const blobs = findBlobs(mask, w, h);
  if (blobs.length < 4) return null;
  const sorted = blobs.map((b) => b.area).sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  const cands = blobs
    .filter((b) => {
      const ar = b.bw / b.bh, fill = b.area / (b.bw * b.bh);
      return ar > 0.7 && ar < 1.4 && fill > 0.55 && fill < 0.9 && b.area > Math.max(40, median * 5);
    })
    .sort((a, b) => b.area - a.area)
    .slice(0, 9);
  if (cands.length < 4) return null;

  const combos: { idx: number[]; score: number }[] = [];
  for (let a = 0; a < cands.length; a++) for (let b = a + 1; b < cands.length; b++)
    for (let c = b + 1; c < cands.length; c++) for (let d = c + 1; d < cands.length; d++) {
      const areas = [a, b, c, d].map((i) => cands[i].area);
      const ratio = Math.max(...areas) / Math.min(...areas);
      if (ratio < 5) combos.push({ idx: [a, b, c, d], score: ratio });
    }
  combos.sort((x, y) => x.score - y.score);

  let located: Detection | null = null;
  for (const { idx } of combos.slice(0, 10)) {
    const pts = idx.map((i) => [cands[i].cx, cands[i].cy] as Pt);
    const mx = pts.reduce((s, p) => s + p[0], 0) / 4;
    const my = pts.reduce((s, p) => s + p[1], 0) / 4;
    pts.sort((p, q) => Math.atan2(p[1] - my, p[0] - mx) - Math.atan2(q[1] - my, q[0] - mx));
    const cross = (i: number) => {
      const p = pts[i], q = pts[(i + 1) % 4], r = pts[(i + 2) % 4];
      return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]);
    };
    if (!(cross(0) > 0 && cross(1) > 0 && cross(2) > 0 && cross(3) > 0)) continue;
    const full = pts.map(([x, y]) => [x * k, y * k] as Pt);
    located ??= { quad: full, decoded: false };

    let s0 = 0;
    for (let i = 1; i < 4; i++) if (pts[i][0] + pts[i][1] < pts[s0][0] + pts[s0][1]) s0 = i;
    for (let r = 0; r < 4; r++) {
      const ord = [0, 1, 2, 3].map((i) => pts[(s0 + r + i) % 4]);
      const H = homography(MARKERS_MM, ord);
      if (!H) continue;
      const bits = sampleSlots(g, w, h, H);
      if (!bits) continue;
      const card = decodeBits(bits);
      if (card) {
        const fullOrd = ord.map(([x, y]) => [x * k, y * k] as Pt);
        return { quad: fullOrd, decoded: true, card, bits, H: homography(MARKERS_MM, fullOrd)! };
      }
    }
  }
  return located;
}

export function imageDataToGray(img: { data: Uint8ClampedArray; width: number; height: number }): Uint8Array {
  const out = new Uint8Array(img.width * img.height);
  const d = img.data;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) out[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return out;
}
