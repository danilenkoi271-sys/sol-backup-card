// Both sides of the card, drawn on a canvas in millimetres (CR80: 85.6 x 53.98 mm).
// The front mirrors the Canva design (paper / PHYSICAL / Solana circle / COLD / rings).
// The back carries the morse ring: white dashes on the same dark grey so a camera reads it cleanly.

import { CARD_W, CARD_H, LINE_T, MARKERS_MM, MARKER_R_IN, MARKER_R_OUT, runsOf } from "./ring";

export { CARD_W, CARD_H };
export const DPI = 300;
export const PX_PER_MM = DPI / 25.4;
export const CARD_PX_W = Math.round(CARD_W * PX_PER_MM);
export const CARD_PX_H = Math.round(CARD_H * PX_PER_MM);

export const CARD_BG = "#1a1a1a";
export const SOL_PURPLE = "#9945FF";
export const SOL_GREEN = "#14F195";
/** Revolut uses a paid typeface (Aeonik); Figtree is the closest free one */
export const FONT = '"Figtree", system-ui, sans-serif';

type Ctx = CanvasRenderingContext2D;

export async function loadCardFonts() {
  try {
    await Promise.all([document.fonts.load('800 20px "Figtree"'), document.fonts.load('500 20px "Figtree"')]);
  } catch { /* system fonts */ }
}

export function newCardCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = CARD_PX_W;
  c.height = CARD_PX_H;
  return c;
}

function begin(c: HTMLCanvasElement) {
  const ctx = c.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.scale(PX_PER_MM, PX_PER_MM);
  ctx.fillStyle = CARD_BG;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.textBaseline = "alphabetic";
  return ctx;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** three slanted bars: my own recreation of the Solana mark */
export function logoPath(ctx: Ctx, x: number, y: number, w: number) {
  const h = w * 0.155, gap = w * 0.085, s = w * 0.17;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const yy = y + i * (h + gap);
    if (i % 2 === 0) { ctx.moveTo(x + s, yy); ctx.lineTo(x + w, yy); ctx.lineTo(x + w - s, yy + h); ctx.lineTo(x, yy + h); }
    else { ctx.moveTo(x, yy); ctx.lineTo(x + w - s, yy); ctx.lineTo(x + w, yy + h); ctx.lineTo(x + s, yy + h); }
    ctx.closePath();
  }
  return w * 0.155 * 3 + w * 0.085 * 2;
}

function spacedL(ctx: Ctx, text: string, x: number, y: number, spacing: number) {
  let cx = x;
  for (const ch of text) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + spacing; }
  return cx - x - spacing;
}

function textWidth(ctx: Ctx, text: string, spacing: number) {
  let w = 0;
  for (const ch of text) w += ctx.measureText(ch).width + spacing;
  return w - spacing;
}

/** black disc, white ring, Solana mark */
function solCircle(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#000"; ctx.fill();
  ctx.lineWidth = r * 0.07; ctx.strokeStyle = "#fff"; ctx.stroke();
  const w = r * 1.18, h = w * 0.635;
  const x = cx - w / 2, y = cy - h / 2;
  logoPath(ctx, x, y, w);
  const g = ctx.createLinearGradient(x, y + h, x + w, y);
  g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN);
  ctx.fillStyle = g; ctx.fill();
}

/** the "paper network" mark: a white ring and a gradient ring */
function rings(ctx: Ctx, cx: number, cy: number, totalW: number) {
  const s = totalW / 128, r = 42 * s, lw = 4 * s;
  ctx.lineWidth = lw;
  ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(cx - 20 * s, cy, r, 0, Math.PI * 2); ctx.stroke();
  const g = ctx.createLinearGradient(cx + 20 * s - r, cy + r, cx + 20 * s + r, cy - r);
  g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN);
  ctx.strokeStyle = g; ctx.beginPath(); ctx.arc(cx + 20 * s, cy, r, 0, Math.PI * 2); ctx.stroke();
}

/** fine line-art, drawn by me: circuit-style traces with 45° bends */
function lineArt(ctx: Ctx, alpha: number, seed: number) {
  const r = rng(seed);
  const D = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`; ctx.fillStyle = CARD_BG; ctx.lineWidth = 0.13; ctx.lineJoin = "round";
  for (let i = 0; i < 46; i++) {
    let x = r() * CARD_W, y = r() * CARD_H, d = Math.floor(r() * 8);
    ctx.beginPath(); ctx.moveTo(x, y);
    const legs = 3 + Math.floor(r() * 3);
    for (let l = 0; l < legs; l++) {
      const len = 3 + r() * 9;
      x += D[d][0] * len; y += D[d][1] * len; ctx.lineTo(x, y);
      d = (d + (r() < 0.5 ? 1 : 7)) % 8;
    }
    ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 0.45, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// ───────────────────────── FRONT ─────────────────────────

export function drawFront(c: HTMLCanvasElement) {
  const ctx = begin(c);
  const cx = CARD_W / 2;

  lineArt(ctx, 0.14, 0x9a11);
  // calm the art behind the type and the logo
  const fade = ctx.createRadialGradient(18, 12, 2, 18, 12, 30);
  fade.addColorStop(0, "rgba(26,26,26,0.95)"); fade.addColorStop(1, "rgba(26,26,26,0)");
  ctx.fillStyle = fade; ctx.fillRect(0, 0, CARD_W, CARD_H);
  const plate = ctx.createRadialGradient(cx, 27.2, 10, cx, 27.2, 19);
  plate.addColorStop(0, "rgba(26,26,26,0.96)"); plate.addColorStop(1, "rgba(26,26,26,0)");
  ctx.fillStyle = plate; ctx.fillRect(0, 0, CARD_W, CARD_H);

  ctx.fillStyle = "#fff"; ctx.textAlign = "left";
  ctx.font = `800 11.6px ${FONT}`;
  spacedL(ctx, "paper", 5.8, 13.4, -0.38);

  ctx.font = `800 2.5px ${FONT}`;
  const phys = "PHYSICAL";
  spacedL(ctx, phys, CARD_W - 6.2 - textWidth(ctx, phys, 0.12), 10.6, 0.12);

  solCircle(ctx, cx, 27.2, 12.4);

  ctx.fillStyle = "#fff";
  ctx.font = `800 3.1px ${FONT}`;
  const cold = "COLD";
  spacedL(ctx, cold, 71.9 - textWidth(ctx, cold, 0.15) / 2, 34.6, 0.15);
  rings(ctx, 71.9, 43.8, 18);
}

// ───────────────────────── BACK ─────────────────────────

export interface BackOpts { bits: Uint8Array }

export function drawBack(c: HTMLCanvasElement, o: BackOpts) {
  const ctx = begin(c);
  const cx = CARD_W / 2;

  // very faint rings behind the centre (kept dim and inside the ring so the camera ignores them)
  ctx.save();
  ctx.beginPath(); ctx.rect(9, 9, CARD_W - 18, CARD_H - 18); ctx.clip();
  ctx.strokeStyle = "rgba(255,255,255,0.06)"; ctx.lineWidth = 0.18;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.arc(cx - 6 - i * 2.4, 27, 24 + i * 6, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + 6 + i * 2.4, 27, 24 + i * 6, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();

  // the ring: dashes and dots
  ctx.strokeStyle = "#fff"; ctx.lineWidth = LINE_T; ctx.lineCap = "round";
  const r = LINE_T / 2;
  ctx.beginPath();
  for (const run of runsOf(o.bits)) {
    const dx = run.b[0] - run.a[0], dy = run.b[1] - run.a[1];
    const len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
    ctx.moveTo(run.a[0] + ux * r, run.a[1] + uy * r);
    ctx.lineTo(run.b[0] - ux * r, run.b[1] - uy * r);
  }
  ctx.stroke();

  // corner marks
  ctx.fillStyle = "#fff";
  for (const [mx, my] of MARKERS_MM) {
    ctx.beginPath();
    ctx.arc(mx, my, MARKER_R_OUT, 0, Math.PI * 2);
    ctx.arc(mx, my, MARKER_R_IN, 0, Math.PI * 2, true);
    ctx.fill("evenodd");
  }

  // centre
  solCircle(ctx, cx, 20.6, 7.4);
  ctx.fillStyle = "#fff"; ctx.textAlign = "left";
  ctx.font = `800 3.6px ${FONT}`;
  const url = "paperwallet.online";
  spacedL(ctx, url, cx - textWidth(ctx, url, -0.05) / 2, 36.4, -0.05);
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.font = `500 1.6px ${FONT}`;
  const hint = "Show the whole card to the camera";
  spacedL(ctx, hint, cx - textWidth(ctx, hint, 0.1) / 2, 40.6, 0.1);
}

export function canvasToGray(c: HTMLCanvasElement) {
  const img = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
  const out = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; i < img.data.length; i += 4, j++) out[j] = (img.data[i] * 77 + img.data[i + 1] * 150 + img.data[i + 2] * 29) >> 8;
  return out;
}
