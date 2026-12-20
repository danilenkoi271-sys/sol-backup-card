// The back of the card, drawn on a canvas in millimetres (CR80: 85.6 x 53.98 mm).
// (The front is the finished design in /public/card-front.png.)
// The back carries the morse ring: white dashes on the same dark grey as the front,
// so a camera reads it cleanly.

import { CARD_W, CARD_H, LINE_T, MARKERS_MM, MARKER_R_IN, MARKER_R_OUT, runsOf } from "./ring";
import { P_CENTER, P_PATH } from "./logo";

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

/** the paper mark: black disc, gradient ring, white P */
function pCircle(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#000"; ctx.fill();
  const g = ctx.createLinearGradient(cx - r, cy + r, cx + r, cy - r);
  g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN);
  ctx.lineWidth = r * 0.098; ctx.strokeStyle = g; ctx.stroke();
  const s = r * 0.025;
  ctx.save();
  ctx.translate(cx - P_CENTER[0] * s, cy - P_CENTER[1] * s);
  ctx.scale(s, s);
  ctx.fillStyle = "#fff";
  ctx.fill(new Path2D(P_PATH), "evenodd");
  ctx.restore();
}

export interface BackOpts { bits: Uint8Array }

export function drawBack(c: HTMLCanvasElement, o: BackOpts) {
  const ctx = c.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.scale(PX_PER_MM, PX_PER_MM);
  ctx.fillStyle = CARD_BG;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.textBaseline = "alphabetic";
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
  pCircle(ctx, cx, 20.6, 7.4);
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
