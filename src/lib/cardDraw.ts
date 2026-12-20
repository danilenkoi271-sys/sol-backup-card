// The back of the card, drawn on a canvas in millimetres (CR80: 85.6 x 53.98 mm).
// (The front is the finished design in /public/card-front.png.)
// The back carries the morse ring: white dashes on the same dark grey as the front,
// so a camera reads it cleanly.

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

let frontPromise: Promise<HTMLImageElement> | null = null;
/** the finished front design (public/card-front.png); the back reuses its artwork */
export function loadFrontImage(): Promise<HTMLImageElement> {
  frontPromise ??= new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = "/card-front.png";
  });
  return frontPromise;
}

const ART_SCALE = 0.78; // the front design, shrunk so the ring has its own band around it
const FEATHER_MM = 3.2;

/** front artwork, scaled down and softly faded at the edges so it melts into the card */
function drawArt(ctx: Ctx, front: HTMLImageElement) {
  const w = CARD_W * ART_SCALE, h = CARD_H * ART_SCALE;
  const x = (CARD_W - w) / 2, y = (CARD_H - h) / 2;
  const pw = Math.round(w * PX_PER_MM), ph = Math.round(h * PX_PER_MM);
  const off = document.createElement("canvas"); off.width = pw; off.height = ph;
  const o = off.getContext("2d")!;
  o.drawImage(front, 0, 0, pw, ph);
  const mask = document.createElement("canvas"); mask.width = pw; mask.height = ph;
  const m = mask.getContext("2d")!;
  const f = FEATHER_MM * PX_PER_MM;
  m.filter = `blur(${f / 2.2}px)`;
  m.fillStyle = "#fff";
  m.beginPath(); m.roundRect(f, f, pw - 2 * f, ph - 2 * f, f * 0.6); m.fill();
  o.globalCompositeOperation = "destination-in";
  o.drawImage(mask, 0, 0);
  ctx.drawImage(off, x, y, w, h);
}

export interface BackOpts { bits: Uint8Array; front?: HTMLImageElement | null }

export function drawBack(c: HTMLCanvasElement, o: BackOpts) {
  const ctx = c.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.scale(PX_PER_MM, PX_PER_MM);
  ctx.fillStyle = CARD_BG;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.textBaseline = "alphabetic";
  const cx = CARD_W / 2;

  if (o.front) drawArt(ctx, o.front);

  // address plate, over the artwork (left side, clear of the rings graphic)
  const pw = 40.5, ph = 9.2, px = 12.4, py = 39;
  ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 2.2);
  ctx.fillStyle = "rgba(26,26,26,0.94)"; ctx.fill();
  ctx.lineWidth = 0.15; ctx.strokeStyle = "rgba(255,255,255,0.16)"; ctx.stroke();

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

  // text in the plate
  ctx.fillStyle = "#fff"; ctx.textAlign = "left";
  ctx.font = `800 3.5px ${FONT}`;
  const url = "paperwallet.online";
  spacedL(ctx, url, px + 3.4, py + 4.5, -0.05);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `500 1.5px ${FONT}`;
  const hint = "Show the whole card to the camera";
  spacedL(ctx, hint, px + 3.4, py + 7.6, 0.1);
}

export function canvasToGray(c: HTMLCanvasElement) {
  const img = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
  const out = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; i < img.data.length; i += 4, j++) out[j] = (img.data[i] * 77 + img.data[i + 1] * 150 + img.data[i + 2] * 29) >> 8;
  return out;
}
