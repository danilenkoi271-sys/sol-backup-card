// Draws both sides of the card on a canvas, in millimetres (CR80: 85.6 x 53.98 mm).
// The same code feeds the on-screen preview, the PNG export and the self-check.

import QRCode from "qrcode";
import { DATA_CELLS, MARKER_CENTERS, MARKER_RADIUS, DOT_RADIUS, N, isMarkerCell } from "./dots";

export const CARD_W = 85.6;
export const CARD_H = 53.98;
export const DPI = 300;
export const PX_PER_MM = DPI / 25.4;
export const CARD_PX_W = Math.round(CARD_W * PX_PER_MM);
export const CARD_PX_H = Math.round(CARD_H * PX_PER_MM);

export const SOL_PURPLE = "#9945FF";
export const SOL_GREEN = "#14F195";
const INK = "#0B0B12";

export const DISPLAY_FONT = '"Space Grotesk", system-ui, sans-serif';
export const MONO_FONT = '"JetBrains Mono", ui-monospace, monospace';

// panel geometry on the back (mm)
const PITCH = 1.15;
export const PANEL_SIZE = N * PITCH;
export const PANEL_X = CARD_W - 4 - PANEL_SIZE;
export const PANEL_Y = 18.2;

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
  return ctx;
}

function sol(ctx: Ctx, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, SOL_PURPLE);
  g.addColorStop(1, SOL_GREEN);
  return g;
}

/** three slanted bars, my own recreation of the Solana mark */
function logoPath(ctx: Ctx, x: number, y: number, w: number) {
  const h = w * 0.155; // bar height
  const gap = w * 0.085;
  const s = w * 0.17; // slant
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const yy = y + i * (h + gap);
    if (i % 2 === 0) {
      ctx.moveTo(x + s, yy); ctx.lineTo(x + w, yy); ctx.lineTo(x + w - s, yy + h); ctx.lineTo(x, yy + h);
    } else {
      ctx.moveTo(x, yy); ctx.lineTo(x + w - s, yy); ctx.lineTo(x + w, yy + h); ctx.lineTo(x + s, yy + h);
    }
    ctx.closePath();
  }
  return h * 3 + gap * 2;
}

function background(ctx: Ctx, flip = false) {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const blob = (cx: number, cy: number, r: number, col: string) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, col);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
  };
  if (!flip) {
    blob(8, 4, 52, "rgba(153,69,255,0.42)");
    blob(86, 56, 48, "rgba(20,241,149,0.30)");
    blob(60, 10, 26, "rgba(0,194,255,0.10)");
  } else {
    blob(-4, 58, 46, "rgba(153,69,255,0.26)");
    blob(90, -4, 40, "rgba(20,241,149,0.12)");
  }
  // lattice texture
  ctx.fillStyle = "rgba(255,255,255,0.055)";
  for (let y = 1.2; y < CARD_H; y += 2.1) for (let x = 1.2; x < CARD_W; x += 2.1) {
    ctx.beginPath(); ctx.arc(x, y, 0.13, 0, Math.PI * 2); ctx.fill();
  }
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function spaced(ctx: Ctx, text: string, x: number, y: number, spacing: number, align: "left" | "right" = "left") {
  const widths = [...text].map((ch) => ctx.measureText(ch).width + spacing);
  const total = widths.reduce((a, b) => a + b, 0) - spacing;
  let cx = align === "right" ? x - total : x;
  [...text].forEach((ch, i) => { ctx.fillText(ch, cx, y); cx += widths[i]; });
  return total;
}

// ───────────────────────── FRONT ─────────────────────────

export function drawFront(c: HTMLCanvasElement, opts: { address?: string }) {
  const ctx = begin(c);
  background(ctx);

  // giant ghost logo, bleeding off the right edge
  ctx.save();
  ctx.globalAlpha = 0.16;
  logoPath(ctx, 46, -1, 62);
  ctx.fillStyle = sol(ctx, 50, 50, 100, 0);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.5;
  logoPath(ctx, 46, -1, 62);
  ctx.strokeStyle = sol(ctx, 50, 50, 100, 0);
  ctx.lineWidth = 0.12;
  ctx.stroke();
  ctx.restore();

  // holo sheen
  ctx.save();
  const sheen = ctx.createLinearGradient(0, CARD_H, CARD_W, 0);
  sheen.addColorStop(0.38, "rgba(255,255,255,0)");
  sheen.addColorStop(0.5, "rgba(255,255,255,0.07)");
  sheen.addColorStop(0.62, "rgba(255,255,255,0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.restore();

  // mark + wordmark
  const markW = 9.2;
  const mh = logoPath(ctx, 6, 6.2, markW);
  ctx.fillStyle = sol(ctx, 6, 6.2 + mh, 6 + markW, 6.2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = `700 4.1px ${DISPLAY_FONT}`;
  ctx.textBaseline = "alphabetic";
  spaced(ctx, "SOLANA", 17.4, 6.2 + mh / 2 + 1.45, 0.62);

  // headline
  ctx.font = `700 11.2px ${DISPLAY_FONT}`;
  ctx.fillStyle = "#fff";
  spaced(ctx, "BACKUP", 6, 31.2, 0.35);
  ctx.font = `700 11.2px ${DISPLAY_FONT}`;
  const wallet = ctx.createLinearGradient(6, 0, 62, 0);
  wallet.addColorStop(0, SOL_PURPLE);
  wallet.addColorStop(0.55, "#4FD1E8");
  wallet.addColorStop(1, SOL_GREEN);
  ctx.fillStyle = wallet;
  spaced(ctx, "WALLET", 6, 41.2, 0.35);

  // footer
  ctx.font = `500 1.9px ${MONO_FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  spaced(ctx, opts.address ? `${opts.address.slice(0, 4)} ${opts.address.slice(4, 8)} ··· ${opts.address.slice(-8, -4)} ${opts.address.slice(-4)}` : "···· ···· ··· ···· ····", 6, 48.2, 0.18);
  ctx.fillStyle = "rgba(255,255,255,0.32)";
  ctx.font = `500 1.5px ${MONO_FONT}`;
  spaced(ctx, "SOL  ·  COLD STORAGE  ·  ENCRYPTED", 6, 50.4, 0.22);

  // SOL coin, bottom right
  const cx = CARD_W - 9.5, cy = CARD_H - 9.2;
  ctx.beginPath(); ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(11,11,18,0.85)"; ctx.fill();
  ctx.lineWidth = 0.55; ctx.strokeStyle = sol(ctx, cx - 5, cy + 5, cx + 5, cy - 5); ctx.stroke();
  const lw = 5.4;
  const lh = logoPath(ctx, cx - lw / 2, cy - 1.95, lw);
  void lh;
  ctx.fillStyle = sol(ctx, cx - 3, cy + 3, cx + 3, cy - 3); ctx.fill();
  ctx.font = `700 1.5px ${MONO_FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.textAlign = "center";
  ctx.fillText("SOL", cx, cy + 4.7 + 0.1);
  ctx.textAlign = "left";
}

// ───────────────────────── BACK ─────────────────────────

function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }
function dotColor(t: number) {
  // soft violet → cyan → green across the panel
  const stops = [[182, 132, 255], [96, 190, 255], [20, 241, 149]];
  const k = t * 2, i = Math.min(1, Math.floor(k)), f = k - i;
  const [r, g, b] = stops[i].map((v, j) => Math.round(lerp(v, stops[i + 1][j], f)));
  return `rgb(${r},${g},${b})`;
}

export interface BackOpts {
  bits: Uint8Array | null; // dot panel; null = placeholder pattern
  qrUrl: string;
  address?: string;
  hint?: string;
}

export async function drawBack(c: HTMLCanvasElement, o: BackOpts) {
  const ctx = begin(c);
  background(ctx, true);

  // header
  const mh = logoPath(ctx, 5, 5, 5.2);
  ctx.fillStyle = sol(ctx, 5, 5 + mh, 10.2, 5); ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = `700 2.7px ${DISPLAY_FONT}`;
  ctx.textBaseline = "alphabetic";
  spaced(ctx, "BACKUP WALLET", 12, 8.1, 0.38);
  ctx.fillStyle = sol(ctx, 5, 0, 60, 0);
  ctx.fillRect(5, 11.4, 38, 0.18);

  // instructions
  ctx.font = `500 1.75px ${MONO_FONT}`;
  const steps: [string, string][] = [
    ["01", "Scan the QR, top right"],
    ["02", "Aim at the dot panel"],
    ["03", "Enter your passphrase"],
  ];
  steps.forEach(([n, t], i) => {
    const y = 15.6 + i * 3.7;
    ctx.fillStyle = SOL_GREEN; ctx.fillText(n, 5, y);
    ctx.fillStyle = "rgba(255,255,255,0.78)"; ctx.fillText(t, 9.3, y);
  });

  if (o.hint) {
    ctx.font = `500 1.5px ${MONO_FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillText("HINT", 5, 28.1);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.font = `500 1.75px ${MONO_FONT}`;
    ctx.fillText(o.hint.slice(0, 26), 5, 30.4);
  }

  // address (public, safe)
  ctx.font = `500 1.5px ${MONO_FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.fillText("PUBLIC ADDRESS · SAFE TO SHARE", 5, 38.6);
  ctx.font = `500 1.85px ${MONO_FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  const a = o.address ?? "";
  if (a) { ctx.fillText(a.slice(0, 22), 5, 41.4); ctx.fillText(a.slice(22), 5, 43.9); }
  else { ctx.fillText("generate a wallet to fill this in", 5, 41.4); }

  ctx.font = `500 1.25px ${MONO_FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.fillText("AES-256-GCM · fan-made card, not affiliated", 5, 49.3);
  ctx.fillText("with Solana Labs · keep passphrase separate", 5, 50.8);

  // QR (tiny, top right)
  const qrTile = 12, qx = CARD_W - 4 - qrTile, qy = 4;
  roundRect(ctx, qx, qy, qrTile, qrTile, 0.9);
  ctx.fillStyle = "#F4F4F8"; ctx.fill();
  const qr = QRCode.create(o.qrUrl, { errorCorrectionLevel: "L" });
  const mods = qr.modules.size;
  const quiet = 1.0;
  const cell = (qrTile - quiet * 2) / mods;
  ctx.fillStyle = INK;
  for (let y = 0; y < mods; y++) for (let x = 0; x < mods; x++)
    if (qr.modules.get(x, y)) ctx.fillRect(qx + quiet + x * cell - 0.004, qy + quiet + y * cell - 0.004, cell + 0.008, cell + 0.008);

  // dot panel
  const pad = 1.4;
  roundRect(ctx, PANEL_X - pad, PANEL_Y - pad, PANEL_SIZE + pad * 2, PANEL_SIZE + pad * 2, 1.4);
  ctx.fillStyle = "#06060B"; ctx.fill();
  ctx.lineWidth = 0.16; ctx.strokeStyle = sol(ctx, PANEL_X, PANEL_Y + PANEL_SIZE, PANEL_X + PANEL_SIZE, PANEL_Y); ctx.stroke();

  const px = (cx: number) => PANEL_X + cx * PITCH;
  const py = (cy: number) => PANEL_Y + cy * PITCH;
  // ghost dots (the "off" cells) + real dots
  DATA_CELLS.forEach(([x, y], i) => {
    const on = o.bits ? o.bits[i] === 1 : ((x * 7 + y * 13) % 5 < 2);
    ctx.beginPath();
    ctx.arc(px(x + 0.5), py(y + 0.5), DOT_RADIUS * PITCH, 0, Math.PI * 2);
    ctx.fillStyle = on ? dotColor((x + y) / (2 * N)) : "rgba(160,130,255,0.13)";
    ctx.fill();
  });
  // corner markers: ring dots
  MARKER_CENTERS.forEach(([mx, my], i) => {
    const col = dotColor(i === 0 ? 0 : i === 2 ? 1 : 0.5);
    ctx.beginPath();
    ctx.arc(px(mx), py(my), MARKER_RADIUS * PITCH, 0, Math.PI * 2);
    ctx.arc(px(mx), py(my), 0.38 * PITCH, 0, Math.PI * 2, true);
    ctx.fillStyle = col;
    ctx.fill("evenodd");
  });
  void isMarkerCell;
}

export function canvasToGray(c: HTMLCanvasElement) {
  const ctx = c.getContext("2d")!;
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const out = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; i < img.data.length; i += 4, j++) out[j] = (img.data[i] * 77 + img.data[i + 1] * 150 + img.data[i + 2] * 29) >> 8;
  return out;
}
