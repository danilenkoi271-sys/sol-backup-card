// Both sides of the card, drawn on a canvas in millimetres (CR80: 85.6 x 53.98 mm).
// The same code feeds the preview, the PNG export and the self-check.

import QRCode from "qrcode";
import { CARD_W, CARD_H, LINE_T, MARKERS_MM, MARKER_R_IN, MARKER_R_OUT, runsOf } from "./ring";

export { CARD_W, CARD_H };
export const DPI = 300;
export const PX_PER_MM = DPI / 25.4;
export const CARD_PX_W = Math.round(CARD_W * PX_PER_MM);
export const CARD_PX_H = Math.round(CARD_H * PX_PER_MM);

export const SOL_PURPLE = "#9945FF";
export const SOL_GREEN = "#14F195";
export const INK = "#0A0A0F";
export const DISPLAY_FONT = '"Space Grotesk", system-ui, sans-serif';
export const MONO_FONT = '"JetBrains Mono", ui-monospace, monospace';

type Ctx = CanvasRenderingContext2D;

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
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  return ctx;
}

const diag = (ctx: Ctx) => {
  const g = ctx.createLinearGradient(0, CARD_H, CARD_W, 0);
  g.addColorStop(0, SOL_PURPLE);
  g.addColorStop(1, SOL_GREEN);
  return g;
};

/** my own recreation of the three-bar mark */
export function logoPath(ctx: Ctx, x: number, y: number, w: number) {
  const h = w * 0.155, gap = w * 0.085, s = w * 0.17;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const yy = y + i * (h + gap);
    if (i % 2 === 0) { ctx.moveTo(x + s, yy); ctx.lineTo(x + w, yy); ctx.lineTo(x + w - s, yy + h); ctx.lineTo(x, yy + h); }
    else { ctx.moveTo(x, yy); ctx.lineTo(x + w - s, yy); ctx.lineTo(x + w, yy + h); ctx.lineTo(x + s, yy + h); }
    ctx.closePath();
  }
  return h * 3 + gap * 2;
}

function spaced(ctx: Ctx, text: string, cx: number, y: number, spacing: number) {
  const ws = [...text].map((ch) => ctx.measureText(ch).width + spacing);
  const total = ws.reduce((a, b) => a + b, 0) - spacing;
  let x = cx - total / 2;
  [...text].forEach((ch, i) => { ctx.fillText(ch, x, y); x += ws[i]; });
}

export function drawFront(c: HTMLCanvasElement) {
  const ctx = begin(c);
  const glow = (cx: number, cy: number, r: number, col: string) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, CARD_W, CARD_H);
  };
  glow(CARD_W / 2 - 8, CARD_H / 2 - 4, 30, "rgba(153,69,255,0.22)");
  glow(CARD_W / 2 + 10, CARD_H / 2 + 2, 28, "rgba(20,241,149,0.12)");

  const w = 17;
  const h = logoPath(ctx, CARD_W / 2 - w / 2, 15.5, w);
  const g = ctx.createLinearGradient(CARD_W / 2 - w / 2, 15.5 + h, CARD_W / 2 + w / 2, 15.5);
  g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN);
  ctx.fillStyle = g; ctx.fill();

  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.font = `500 2.3px ${DISPLAY_FONT}`;
  ctx.textBaseline = "alphabetic";
  spaced(ctx, "BACKUP WALLET", CARD_W / 2, 41, 0.95);
}

export interface BackOpts { bits: Uint8Array; qrUrl: string }

export function drawBack(c: HTMLCanvasElement, o: BackOpts) {
  const ctx = begin(c);

  // the ring: dashes & dots
  ctx.strokeStyle = diag(ctx);
  ctx.lineWidth = LINE_T;
  ctx.lineCap = "round";
  const r = LINE_T / 2;
  ctx.beginPath();
  for (const run of runsOf(o.bits)) {
    const dx = run.b[0] - run.a[0], dy = run.b[1] - run.a[1];
    const len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
    ctx.moveTo(run.a[0] + ux * r, run.a[1] + uy * r);
    ctx.lineTo(run.b[0] - ux * r, run.b[1] - uy * r);
  }
  ctx.stroke();

  // corner fiducials
  ctx.fillStyle = diag(ctx);
  for (const [mx, my] of MARKERS_MM) {
    ctx.beginPath();
    ctx.arc(mx, my, MARKER_R_OUT, 0, Math.PI * 2);
    ctx.arc(mx, my, MARKER_R_IN, 0, Math.PI * 2, true);
    ctx.fill("evenodd");
  }

  // tiny QR → the reader
  const tile = 10, qx = CARD_W - 8.2 - tile, qy = 8.2;
  ctx.fillStyle = "#F2F2F6";
  ctx.beginPath(); ctx.roundRect(qx, qy, tile, tile, 0.8); ctx.fill();
  const qr = QRCode.create(o.qrUrl, { errorCorrectionLevel: "L" });
  const mods = qr.modules.size, quiet = 0.9, cell = (tile - quiet * 2) / mods;
  ctx.fillStyle = INK;
  for (let y = 0; y < mods; y++) for (let x = 0; x < mods; x++)
    if (qr.modules.get(x, y)) ctx.fillRect(qx + quiet + x * cell - 0.004, qy + quiet + y * cell - 0.004, cell + 0.008, cell + 0.008);

  // centre: mark, name, one line of instruction
  const w = 8, mx = CARD_W / 2 - w / 2, my = 18;
  const h = logoPath(ctx, mx, my, w);
  const g = ctx.createLinearGradient(mx, my + h, mx + w, my);
  g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN);
  ctx.fillStyle = g; ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.font = `500 1.9px ${DISPLAY_FONT}`;
  spaced(ctx, "BACKUP WALLET", CARD_W / 2, 33.4, 0.75);
  ctx.fillStyle = "rgba(255,255,255,0.36)";
  ctx.font = `500 1.3px ${MONO_FONT}`;
  spaced(ctx, "scan the qr · then show the whole card", CARD_W / 2, 36.6, 0.12);
}

export function canvasToGray(c: HTMLCanvasElement) {
  const img = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
  const out = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; i < img.data.length; i += 4, j++) out[j] = (img.data[i] * 77 + img.data[i + 1] * 150 + img.data[i + 2] * 29) >> 8;
  return out;
}
