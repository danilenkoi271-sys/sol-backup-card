// The "dot code": a 28x28 grid. Four big dots mark the corners, every other cell is
// either a bright dot (1) or a faint ghost dot (0). The bits are a Reed–Solomon
// protected copy of the AES-GCM ciphertext, so the panel looks like random stars
// and is useless without the passphrase.

import { rsEncode, rsDecode } from "./rs";
import { PAYLOAD_LEN, VERSION } from "./crypto";

export const N = 28; // grid cells per side
export const MARK = 3; // corner marker block (cells)
export const NSYM = 16; // parity bytes
export const CODEWORD_LEN = PAYLOAD_LEN + NSYM; // 93 bytes = 744 bits
export const MARKER_RADIUS = 1.1; // in cells
export const DOT_RADIUS = 0.27; // in cells

export function isMarkerCell(x: number, y: number) {
  const nearX = x < MARK || x >= N - MARK;
  const nearY = y < MARK || y >= N - MARK;
  return nearX && nearY;
}

export const MARKER_CENTERS: [number, number][] = [
  [MARK / 2, MARK / 2],
  [N - MARK / 2, MARK / 2],
  [N - MARK / 2, N - MARK / 2],
  [MARK / 2, N - MARK / 2],
];

/** data cells in reading order */
export const DATA_CELLS: [number, number][] = (() => {
  const out: [number, number][] = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!isMarkerCell(x, y)) out.push([x, y]);
  return out;
})();

export function payloadToCells(payload: Uint8Array): Uint8Array {
  if (payload.length !== PAYLOAD_LEN) throw new Error("bad payload length");
  const cw = rsEncode(payload, NSYM);
  const bits = new Uint8Array(DATA_CELLS.length);
  for (let i = 0; i < cw.length * 8; i++) bits[i] = (cw[i >> 3] >> (7 - (i & 7))) & 1;
  // cosmetic fill for the few spare cells (deterministic pseudo-random)
  let s = 0x9e3779b9;
  for (let i = cw.length * 8; i < bits.length; i++) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    bits[i] = s & 1;
  }
  return bits;
}

export function cellsToPayload(bits: ArrayLike<number>): Uint8Array | null {
  const cw = new Uint8Array(CODEWORD_LEN);
  for (let i = 0; i < CODEWORD_LEN * 8; i++) if (bits[i]) cw[i >> 3] |= 1 << (7 - (i & 7));
  const fixed = rsDecode(cw, NSYM);
  if (!fixed) return null;
  const payload = fixed.slice(0, PAYLOAD_LEN);
  return payload[0] === VERSION ? payload : null;
}

// ───────────────────────── image side ─────────────────────────

type Pt = [number, number];

/** 3x3 homography mapping src points to dst points (4 correspondences) */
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

function otsu(gray: Uint8Array | Uint8ClampedArray): number {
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
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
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

/** pixel is "lit" if clearly brighter than its neighbourhood (survives glare / auto-exposure) */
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
      const mean = sum / ((x1 - x0) * (y1 - y0));
      m[y * w + x] = g[y * w + x] > mean + 22 ? 1 : 0;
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

function sampleGrid(g: Uint8Array, w: number, h: number, H: number[]): Uint8Array | null {
  const vals: number[] = [];
  const o = 0.14;
  for (const [cx, cy] of DATA_CELLS) {
    let s = 0, c = 0;
    for (const [dx, dy] of [[0, 0], [o, 0], [-o, 0], [0, o], [0, -o]]) {
      const [px, py] = project(H, cx + 0.5 + dx, cy + 0.5 + dy);
      const v = bilinear(g, w, h, px, py);
      if (v < 0) return null;
      s += v; c++;
    }
    vals.push(s / c);
  }
  // 2-means split between "bright dot" and "ghost dot"
  let lo = Math.min(...vals), hi = Math.max(...vals);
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

/** Try to read a dot panel out of an 8-bit grayscale image. Returns the 77-byte encrypted payload. */
export function decodeGray(gray: Uint8Array | Uint8ClampedArray, width: number, height: number): Uint8Array | null {
  const { g, w, h } = downscale(gray, width, height, 1280);
  const masks = [adaptiveMask(g, w, h), globalMask(g, otsu(g))];
  for (const mask of masks) {
    const hit = decodeFromMask(g, w, h, mask);
    if (hit) return hit;
  }
  return null;
}

function decodeFromMask(g: Uint8Array, w: number, h: number, mask: Uint8Array): Uint8Array | null {
  const blobs = findBlobs(mask, w, h);
  if (blobs.length < 4) return null;

  const sorted = blobs.map((b) => b.area).sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  const cands = blobs
    .filter((b) => {
      const ar = b.bw / b.bh;
      const fill = b.area / (b.bw * b.bh);
      return ar > 0.65 && ar < 1.5 && fill > 0.6 && fill < 0.97 && b.area > Math.max(30, median * 4);
    })
    .sort((a, b) => b.area - a.area)
    .slice(0, 9);
  if (cands.length < 4) return null;

  // all 4-combos, best-matching sizes first
  const combos: { idx: number[]; score: number }[] = [];
  for (let a = 0; a < cands.length; a++)
    for (let b = a + 1; b < cands.length; b++)
      for (let c = b + 1; c < cands.length; c++)
        for (let d = c + 1; d < cands.length; d++) {
          const areas = [a, b, c, d].map((i) => cands[i].area);
          const ratio = Math.max(...areas) / Math.min(...areas);
          if (ratio < 6) combos.push({ idx: [a, b, c, d], score: ratio });
        }
  combos.sort((x, y) => x.score - y.score);

  for (const { idx } of combos.slice(0, 12)) {
    const pts = idx.map((i) => [cands[i].cx, cands[i].cy] as Pt);
    const mx = pts.reduce((s, p) => s + p[0], 0) / 4;
    const my = pts.reduce((s, p) => s + p[1], 0) / 4;
    pts.sort((p, q) => Math.atan2(p[1] - my, p[0] - mx) - Math.atan2(q[1] - my, q[0] - mx));
    const cross = (i: number) => {
      const p = pts[i], q = pts[(i + 1) % 4], r = pts[(i + 2) % 4];
      return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]);
    };
    if (!(cross(0) > 0 && cross(1) > 0 && cross(2) > 0 && cross(3) > 0)) continue;
    let s0 = 0;
    for (let i = 1; i < 4; i++) if (pts[i][0] + pts[i][1] < pts[s0][0] + pts[s0][1]) s0 = i;
    for (let r = 0; r < 4; r++) {
      const ordered = [0, 1, 2, 3].map((i) => pts[(s0 + r + i) % 4]);
      const H = homography(MARKER_CENTERS, ordered);
      if (!H) continue;
      const bits = sampleGrid(g, w, h, H);
      if (!bits) continue;
      const payload = cellsToPayload(bits);
      if (payload) return payload;
    }
  }
  return null;
}

export function imageDataToGray(img: { data: Uint8ClampedArray; width: number; height: number }): Uint8Array {
  const out = new Uint8Array(img.width * img.height);
  const d = img.data;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) out[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return out;
}
