// Both sides of the card, drawn on a canvas in millimetres (CR80: 85.6 x 53.98 mm).
// Four looks share one rule on the back: the ring and corner marks must stay bright on a dark,
// calm background so the camera can read them. Decoration there is kept dim and away from the ring.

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
/** Revolut's own face (Aeonik) is a paid font, so this is the closest free geometric grotesque */
export const REVOLUT_FONT = '"Figtree", "Space Grotesk", system-ui, sans-serif';
export const MONO_FONT = '"JetBrains Mono", ui-monospace, monospace';

export type CardStyle = "paper" | "centurion" | "platinum" | "violet" | "ivory" | "solana" | "sunset" | "circuit" | "aurora" | "warp" | "minimal" | "terminal" | "holo";
export const STYLES: { id: CardStyle; label: string }[] = [
  { id: "paper", label: "paper" },
  { id: "solana", label: "horizon" },
  { id: "sunset", label: "sunset" },
  { id: "circuit", label: "circuit" },
  { id: "aurora", label: "aurora" },
  { id: "warp", label: "warp" },
  { id: "holo", label: "holo" },
  { id: "terminal", label: "terminal" },
  { id: "centurion", label: "black metal" },
  { id: "platinum", label: "platinum" },
  { id: "violet", label: "violet" },
  { id: "ivory", label: "ivory" },
];

type Ctx = CanvasRenderingContext2D;

export function newCardCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = CARD_PX_W;
  c.height = CARD_PX_H;
  return c;
}

const BG: Record<CardStyle, string> = { paper: "#000000", centurion: "#0B0B0E", platinum: "#C9CBD3", violet: "#25104F", ivory: "#F3F2EE", solana: INK, sunset: "#0C0520", circuit: "#060910", aurora: "#07060C", warp: "#05030C", minimal: INK, terminal: "#04080A", holo: "#07070D" };

function begin(c: HTMLCanvasElement, style: CardStyle) {
  const ctx = c.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.scale(PX_PER_MM, PX_PER_MM);
  ctx.fillStyle = BG[style];
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  return ctx;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

function glow(ctx: Ctx, cx: number, cy: number, r: number, col: string) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, CARD_W, CARD_H);
}

/** colour used for the ring + corner marks (bright, so it reads on camera) */
function ringPaint(ctx: Ctx, style: CardStyle): CanvasGradient | string {
  if (style === "terminal") return "#22F7A4";
  const g = ctx.createLinearGradient(0, CARD_H, CARD_W, 0);
  if (style === "holo") {
    g.addColorStop(0, "#C58BFF"); g.addColorStop(0.35, "#6FD8FF"); g.addColorStop(0.7, "#2CF5A3"); g.addColorStop(1, "#FFE27A");
  } else {
    g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN);
  }
  return g;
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
  return h * 3 + gap * 2;
}

function drawMark(ctx: Ctx, x: number, y: number, w: number, style: CardStyle) {
  const fill = (g: string | CanvasGradient) => { ctx.fillStyle = g; ctx.fill(); };
  const solGrad = () => {
    const h = w * 0.55;
    const g = ctx.createLinearGradient(x, y + h, x + w, y);
    g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN);
    return g;
  };
  if (style === "terminal") {
    ctx.save(); ctx.shadowColor = "rgba(34,247,164,0.8)"; ctx.shadowBlur = w * 0.5;
    logoPath(ctx, x, y, w); fill("#22F7A4"); ctx.restore();
  } else if (style === "holo") {
    const d = w * 0.035;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    logoPath(ctx, x - d, y, w); fill("rgba(255,61,203,0.85)");
    logoPath(ctx, x + d, y, w); fill("rgba(0,229,255,0.85)");
    logoPath(ctx, x, y + d * 0.4, w); fill("rgba(255,226,122,0.35)");
    ctx.restore();
    ctx.save(); ctx.globalAlpha = 0.9; logoPath(ctx, x, y, w); fill(solGrad()); ctx.restore();
  } else {
    logoPath(ctx, x, y, w); fill(solGrad());
  }
}

function drawCoin(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(10,10,15,0.88)"; ctx.fill();
  const g = ctx.createLinearGradient(x - r, y + r, x + r, y - r);
  g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN);
  ctx.lineWidth = r * 0.14; ctx.strokeStyle = g; ctx.stroke();
  const w = r * 1.15;
  const h = logoPath(ctx, x - w / 2, y - r * 0.4, w);
  void h;
  ctx.fillStyle = g; ctx.fill();
}

function spaced(ctx: Ctx, text: string, cx: number, y: number, spacing: number) {
  const ws = [...text].map((ch) => ctx.measureText(ch).width + spacing);
  const total = ws.reduce((a, b) => a + b, 0) - spacing;
  let x = cx - total / 2;
  [...text].forEach((ch, i) => { ctx.fillText(ch, x, y); x += ws[i]; });
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}

function sparkle(ctx: Ctx, x: number, y: number, r: number, a: number) {
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill(); ctx.restore();
}

function hexRows(ctx: Ctx, alpha: number, box?: { x0: number; y0: number; x1: number; y1: number }) {
  const r = rng(0xC0FFEE);
  ctx.font = `400 1.45px ${MONO_FONT}`;
  ctx.textBaseline = "alphabetic";
  const { x0, y0, x1, y1 } = box ?? { x0: 0, y0: 0, x1: CARD_W, y1: CARD_H };
  for (let y = y0 + 2; y < y1; y += 2.35) {
    let line = "";
    for (let i = 0; i < 46; i++) line += Math.floor(r() * 16).toString(16) + (i % 4 === 3 ? " " : "");
    ctx.fillStyle = `rgba(34,247,164,${alpha * (0.4 + r() * 0.8)})`;
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    ctx.fillText(line, x0 + 0.5 - r() * 6, y);
    ctx.restore();
  }
}

function scanlines(ctx: Ctx, a: number) {
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  for (let y = 0; y < CARD_H; y += 0.62) ctx.fillRect(0, y, CARD_W, 0.26);
}

function pill(ctx: Ctx, rightX: number, top: number, label: string, filled: boolean) {
  ctx.font = `700 1.5px ${MONO_FONT}`; ctx.textAlign = "left";
  const w = ctx.measureText(label).width + 3.2;
  rr(ctx, rightX - w, top, w, 3.4, 1.7);
  if (filled) {
    const g = ctx.createLinearGradient(rightX - w, 0, rightX, 0); g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN);
    ctx.fillStyle = g; ctx.fill(); ctx.fillStyle = INK;
  } else {
    ctx.fillStyle = "rgba(8,6,16,0.7)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 0.15; ctx.stroke(); ctx.fillStyle = "rgba(255,255,255,0.9)";
  }
  ctx.fillText(label, rightX - w + 1.6, top + 2.25);
  return w;
}

function badge(ctx: Ctx, x: number, y: number) {
  drawCoin(ctx, x, y, 3.7);
  ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.font = `700 2.1px ${DISPLAY_FONT}`; ctx.textAlign = "left";
  ctx.fillText("SOL", x + 5, y + 0.7);
}

function frameLine(ctx: Ctx, inset = 1.5, a = 0.85) {
  ctx.save(); ctx.shadowColor = "rgba(153,69,255,0.8)"; ctx.shadowBlur = 2.2;
  rr(ctx, inset, inset, CARD_W - inset * 2, CARD_H - inset * 2, 3);
  const fg = ctx.createLinearGradient(0, CARD_H, CARD_W, 0); fg.addColorStop(0, SOL_PURPLE); fg.addColorStop(1, SOL_GREEN);
  ctx.strokeStyle = fg; ctx.lineWidth = 0.3; ctx.globalAlpha = a; ctx.stroke(); ctx.restore();
}

function stars(ctx: Ctx, rnd: () => number, n: number, maxY: number) {
  for (let i = 0; i < n; i++) { ctx.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`; ctx.fillRect(rnd() * CARD_W, rnd() * maxY, 0.22, 0.22); }
}

// ───────── physical-card furniture ─────────

function spacedL(ctx: Ctx, text: string, x: number, y: number, spacing: number) {
  let cx = x;
  for (const ch of text) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + spacing; }
  return cx - x - spacing;
}

/** raised lettering: light edge one side, shade the other */
function embossed(ctx: Ctx, text: string, x: number, y: number, font: string, color: string, spacing: number, onLight: boolean) {
  ctx.font = font; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.fillStyle = onLight ? "rgba(255,255,255,0.95)" : "rgba(0,0,0,0.85)"; spacedL(ctx, text, x + 0.09, y + 0.11, spacing);
  ctx.fillStyle = onLight ? "rgba(0,0,0,0.28)" : "rgba(255,255,255,0.32)"; spacedL(ctx, text, x - 0.05, y - 0.06, spacing);
  ctx.fillStyle = color; return spacedL(ctx, text, x, y, spacing);
}

function brushed(ctx: Ctx, onLight: boolean, seed: number) {
  const r = rng(seed);
  ctx.lineCap = "butt";
  for (let i = 0; i < 2600; i++) {
    const y = r() * CARD_H, x = r() * CARD_W, len = 8 + r() * 55;
    ctx.strokeStyle = (onLight ? r() < 0.5 : r() < 0.7) ? `rgba(255,255,255,${0.02 + r() * 0.05})` : `rgba(0,0,0,${0.03 + r() * 0.07})`;
    ctx.lineWidth = 0.05 + r() * 0.05;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
  }
}

function sheen(ctx: Ctx, a: number) {
  const g = ctx.createLinearGradient(0, CARD_H, CARD_W, 0);
  g.addColorStop(0.28, "rgba(255,255,255,0)"); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(0.72, "rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, CARD_W, CARD_H);
}

function emvChip(ctx: Ctx, x: number, y: number, w = 10.4, h = 8) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, "#F1D98F"); g.addColorStop(0.5, "#C9A24E"); g.addColorStop(1, "#E9CE80");
  rr(ctx, x, y, w, h, 1.3); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = "rgba(70,48,12,0.6)"; ctx.lineWidth = 0.14; ctx.lineCap = "butt";
  ctx.beginPath();
  for (const f of [0.33, 0.67]) { ctx.moveTo(x, y + h * f); ctx.lineTo(x + w * 0.3, y + h * f); ctx.moveTo(x + w * 0.7, y + h * f); ctx.lineTo(x + w, y + h * f); }
  ctx.moveTo(x + w * 0.3, y); ctx.lineTo(x + w * 0.3, y + h); ctx.moveTo(x + w * 0.7, y); ctx.lineTo(x + w * 0.7, y + h);
  ctx.stroke();
  rr(ctx, x + w * 0.3, y + h * 0.33, w * 0.4, h * 0.34, 0.5); ctx.stroke();
  rr(ctx, x, y, w, h, 1.3); ctx.lineWidth = 0.22; ctx.stroke();
}

function contactless(ctx: Ctx, x: number, y: number, s: number, color: string) {
  ctx.strokeStyle = color; ctx.lineWidth = s * 0.13; ctx.lineCap = "round";
  for (let i = 1; i <= 4; i++) { ctx.beginPath(); ctx.arc(x - s * 0.55, y, s * (0.22 + i * 0.2), -0.78, 0.78); ctx.stroke(); }
}

/** two overlapping discs, the "network" mark in the corner: purple + green */
function network(ctx: Ctx, cx: number, cy: number, r: number, _onLight: boolean, labelColor: string) {
  const x1 = cx - r * 0.55, x2 = cx + r * 0.55;
  ctx.fillStyle = SOL_PURPLE; ctx.beginPath(); ctx.arc(x1, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = SOL_GREEN; ctx.beginPath(); ctx.arc(x2, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(x1, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = "#3C9DF0"; ctx.beginPath(); ctx.arc(x2, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.fillStyle = labelColor; ctx.font = `700 1.5px ${MONO_FONT}`; ctx.textAlign = "center";
  ctx.fillText("SOL", cx, cy + r + 2.5); ctx.textAlign = "left";
}

function cardNumber(address?: string) {
  const a = address ?? "";
  return a.length >= 8 ? `${a.slice(0, 4)}  ••••  ••••  ${a.slice(-4)}` : "SOL0  ••••  ••••  0000";
}

function markFoil(ctx: Ctx, x: number, y: number, w: number, dark = false) {
  const h = logoPath(ctx, x, y, w);
  const g = ctx.createLinearGradient(x, y + h, x + w, y);
  if (dark) { g.addColorStop(0, "#6B2FD6"); g.addColorStop(1, "#0BBF77"); } else { g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN); }
  ctx.fillStyle = g; ctx.fill();
}

function drawPhysical(ctx: Ctx, style: CardStyle, address?: string) {
  const light = style === "platinum" || style === "ivory";
  const ink = light ? "#1C1C24" : style === "violet" ? "#F4EEFF" : "#D6D6DE";
  const dim = light ? "rgba(28,28,36,0.55)" : "rgba(255,255,255,0.5)";
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";

  // ground
  if (style === "centurion") {
    const g = ctx.createLinearGradient(0, 0, 0, CARD_H); g.addColorStop(0, "#15151A"); g.addColorStop(1, "#08080B");
    ctx.fillStyle = g; ctx.fillRect(0, 0, CARD_W, CARD_H); brushed(ctx, false, 11); sheen(ctx, 0.07);
  } else if (style === "platinum") {
    const g = ctx.createLinearGradient(0, 0, CARD_W, CARD_H); g.addColorStop(0, "#E4E5EA"); g.addColorStop(0.5, "#C4C6CE"); g.addColorStop(1, "#D6D8DE");
    ctx.fillStyle = g; ctx.fillRect(0, 0, CARD_W, CARD_H); brushed(ctx, true, 29); sheen(ctx, 0.35);
  } else if (style === "violet") {
    const g = ctx.createLinearGradient(0, 0, CARD_W, CARD_H); g.addColorStop(0, "#2D1368"); g.addColorStop(1, "#1C0A44");
    ctx.fillStyle = g; ctx.fillRect(0, 0, CARD_W, CARD_H);
    // tone-on-tone mark, like a watermark
    logoPath(ctx, 38, -2, 70); ctx.fillStyle = "rgba(255,255,255,0.04)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.06)"; ctx.lineWidth = 0.15; ctx.stroke();
    sheen(ctx, 0.05);
  } else {
    ctx.fillStyle = "#F3F2EE"; ctx.fillRect(0, 0, CARD_W, CARD_H);
    const r = rng(5); ctx.fillStyle = "rgba(0,0,0,0.035)";
    for (let i = 0; i < 1400; i++) ctx.fillRect(r() * CARD_W, r() * CARD_H, 0.12, 0.12);
  }

  if (style !== "ivory") {
    // brand, top-left
    markFoil(ctx, 6.2, 6, 11.5, light && style === "platinum");
    embossed(ctx, "PAPERWALLET", 20.6, 11.3, `500 3.1px ${DISPLAY_FONT}`, ink, 0.95, light);
    emvChip(ctx, 6.2, 21);
    contactless(ctx, 24.6, 25, 3.4, dim);
    embossed(ctx, cardNumber(address), 6.2, 37.4, `500 3.3px ${MONO_FONT}`, ink, 0.5, light);
    embossed(ctx, "MEMBER SINCE 26     VALID THRU ∞", 6.4, 42.6, `500 1.5px ${MONO_FONT}`, dim, 0.35, light);
    embossed(ctx, "SEED PHRASE BACKUP", 6.2, 48.2, `500 2.5px ${DISPLAY_FONT}`, ink, 0.7, light);
    network(ctx, CARD_W - 11.6, CARD_H - 14, 4.2, light, dim);
  } else {
    markFoil(ctx, 6.2, 6.2, 10.5, true);
    contactless(ctx, CARD_W - 6.6, 10, 3.6, "rgba(28,28,36,0.7)");
    emvChip(ctx, 6.2, 21.5);
    ctx.fillStyle = "rgba(28,28,36,0.5)"; ctx.font = `500 1.8px ${MONO_FONT}`;
    spacedL(ctx, cardNumber(address), 6.2, 36.4, 0.45);
    ctx.fillStyle = "#14141A"; ctx.font = `700 8.6px ${DISPLAY_FONT}`;
    spacedL(ctx, "paperwallet", 5.6, 47.4, -0.15);
    network(ctx, CARD_W - 11.6, CARD_H - 14, 4.2, true, "rgba(28,28,36,0.55)");
  }
}

// ───────────────────────── FRONT ─────────────────────────

export function drawFront(c: HTMLCanvasElement, style: CardStyle = "paper", address?: string) {
  const ctx = begin(c, style);
  const cx = CARD_W / 2;
  ctx.textBaseline = "alphabetic";
  if (style === "paper") {
    // plain black, one word
    ctx.fillStyle = "#fff"; ctx.font = `800 24px ${REVOLUT_FONT}`; ctx.textAlign = "left";
    const w = (() => { let t = 0; for (const ch of "paper") t += ctx.measureText(ch).width - 0.55; return t + 0.55; })();
    spacedL(ctx, "paper", cx - w / 2, 32.6, -0.55);
    return;
  }
  if (style === "centurion" || style === "platinum" || style === "violet" || style === "ivory") { drawPhysical(ctx, style, address); return; }

  if (style === "solana") {
    const HZ = 30; // horizon
    const rnd = rng(0x501a);
    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, HZ);
    sky.addColorStop(0, "#0E0524"); sky.addColorStop(0.75, "#241047"); sky.addColorStop(1, "#3A1673");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, CARD_W, HZ);
    glow(ctx, 6, 2, 40, "rgba(153,69,255,0.55)");
    glow(ctx, CARD_W - 6, 6, 32, "rgba(0,194,255,0.22)");
    // floor
    const floor = ctx.createLinearGradient(0, HZ, 0, CARD_H);
    floor.addColorStop(0, "#14082B"); floor.addColorStop(1, "#05030A");
    ctx.fillStyle = floor; ctx.fillRect(0, HZ, CARD_W, CARD_H - HZ);
    // speed streaks + stars in the sky
    for (let i = 0; i < 9; i++) {
      const x = rnd() * CARD_W, y = 2 + rnd() * (HZ - 8), len = 10 + rnd() * 22;
      const g = ctx.createLinearGradient(x, y, x + len, y - len * 0.36);
      g.addColorStop(0, "rgba(153,69,255,0)"); g.addColorStop(1, i % 2 ? "rgba(20,241,149,0.55)" : "rgba(190,140,255,0.55)");
      ctx.strokeStyle = g; ctx.lineWidth = 0.16 + rnd() * 0.12; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y - len * 0.36); ctx.stroke();
    }
    for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`; ctx.fillRect(rnd() * CARD_W, rnd() * (HZ - 2), 0.22, 0.22); }
    // horizon glow
    const hg = ctx.createLinearGradient(0, HZ - 5, 0, HZ + 2.5);
    hg.addColorStop(0, "rgba(20,241,149,0)"); hg.addColorStop(0.72, "rgba(20,241,149,0.55)"); hg.addColorStop(1, "rgba(153,69,255,0)");
    ctx.fillStyle = hg; ctx.fillRect(0, HZ - 5, CARD_W, 7.5);
    // neon perspective grid
    ctx.save(); ctx.beginPath(); ctx.rect(0, HZ, CARD_W, CARD_H - HZ); ctx.clip();
    const grid = ctx.createLinearGradient(0, HZ, 0, CARD_H);
    grid.addColorStop(0, "rgba(20,241,149,0.95)"); grid.addColorStop(0.5, "rgba(120,110,255,0.8)"); grid.addColorStop(1, "rgba(153,69,255,0.9)");
    ctx.strokeStyle = grid; ctx.shadowColor = "rgba(153,69,255,0.9)"; ctx.shadowBlur = 1.6; ctx.lineWidth = 0.17;
    for (let i = -16; i <= 16; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 1.1, HZ); ctx.lineTo(cx + i * 11, CARD_H + 1); ctx.stroke(); }
    for (let k = 0; k < 9; k++) { const y = HZ + (CARD_H - HZ) * Math.pow(k / 8.4, 2.1) + 0.3; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CARD_W, y); ctx.stroke(); }
    ctx.restore();
    // the mark, with a reflection in the floor
    const mw = 34, mx = 46, my = 5;
    const mh = mw * 0.155 * 3 + mw * 0.085 * 2;
    const mg = ctx.createLinearGradient(mx, my + mh, mx + mw, my);
    mg.addColorStop(0, SOL_PURPLE); mg.addColorStop(0.5, "#5B9BFF"); mg.addColorStop(1, SOL_GREEN);
    ctx.save(); ctx.translate(0, HZ); ctx.scale(1, -0.55); ctx.translate(0, -HZ);
    ctx.globalAlpha = 0.22; logoPath(ctx, mx, my, mw); ctx.fillStyle = mg; ctx.fill(); ctx.restore();
    ctx.save(); ctx.shadowColor = "rgba(20,241,149,0.75)"; ctx.shadowBlur = 5;
    logoPath(ctx, mx - 0.5, my + 0.5, mw); ctx.strokeStyle = "rgba(190,140,255,0.55)"; ctx.lineWidth = 0.25; ctx.stroke(); // echo outline
    logoPath(ctx, mx, my, mw); ctx.fillStyle = mg; ctx.fill(); ctx.restore();
    ctx.save(); logoPath(ctx, mx, my, mw); ctx.clip();
    const hl = ctx.createLinearGradient(mx, my, mx + mw * 0.6, my + mh);
    hl.addColorStop(0, "rgba(255,255,255,0.35)"); hl.addColorStop(0.45, "rgba(255,255,255,0)");
    ctx.fillStyle = hl; ctx.fillRect(0, 0, CARD_W, CARD_H); ctx.restore();
    // backing for the text over the grid
    const tb = ctx.createLinearGradient(0, 0, 54, 0);
    tb.addColorStop(0, "rgba(5,3,10,0.88)"); tb.addColorStop(1, "rgba(5,3,10,0)");
    ctx.fillStyle = tb; ctx.fillRect(0, HZ, 54, CARD_H - HZ);
    // top-left: SOL coin
    drawCoin(ctx, 9.4, 9.4, 3.7);
    ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.font = `700 2.1px ${DISPLAY_FONT}`; ctx.textAlign = "left";
    ctx.fillText("SOL", 14.4, 10.1);
    // wordmark, stacked
    ctx.fillStyle = "#fff"; ctx.font = `700 8.2px ${DISPLAY_FONT}`;
    ctx.fillText("paper", 5.4, 22.6);
    const wg = ctx.createLinearGradient(5, 0, 40, 0); wg.addColorStop(0, "#B07CFF"); wg.addColorStop(1, SOL_GREEN);
    ctx.fillStyle = wg; ctx.fillText("wallet", 5.4, 30.4);
    // under the horizon: small print + pills
    ctx.fillStyle = "rgba(255,255,255,0.62)"; ctx.font = `500 1.55px ${MONO_FONT}`;
    ctx.fillText("SEED PHRASE  ·  COLD STORAGE", 5.6, 41.2);
    ctx.fillStyle = "rgba(20,241,149,0.9)"; ctx.fillText("◢  SOLANA  ·  ED25519", 5.6, 44.6);
    const pill = (x: number, label: string, filled: boolean) => {
      ctx.font = `700 1.5px ${MONO_FONT}`;
      const w = ctx.measureText(label).width + 3.2;
      rr(ctx, x - w, 42.6, w, 3.4, 1.7);
      if (filled) { const g = ctx.createLinearGradient(x - w, 0, x, 0); g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN); ctx.fillStyle = g; ctx.fill(); ctx.fillStyle = INK; }
      else { ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 0.15; ctx.stroke(); ctx.fillStyle = "rgba(255,255,255,0.85)"; }
      ctx.fillText(label, x - w + 1.6, 44.7);
      return w;
    };
    const w1 = pill(CARD_W - 5.5, "MAINNET", true);
    pill(CARD_W - 5.5 - w1 - 1.4, "BACKUP", false);
    // gradient frame
    ctx.save(); ctx.shadowColor = "rgba(153,69,255,0.8)"; ctx.shadowBlur = 2.2;
    rr(ctx, 1.5, 1.5, CARD_W - 3, CARD_H - 3, 3);
    const fg = ctx.createLinearGradient(0, CARD_H, CARD_W, 0); fg.addColorStop(0, SOL_PURPLE); fg.addColorStop(1, SOL_GREEN);
    ctx.strokeStyle = fg; ctx.lineWidth = 0.3; ctx.globalAlpha = 0.85; ctx.stroke(); ctx.restore();
  }

  if (style === "sunset") {
    const HZ = 33, rnd = rng(0x5e7);
    const sky = ctx.createLinearGradient(0, 0, 0, HZ);
    sky.addColorStop(0, "#0C0520"); sky.addColorStop(1, "#32105F");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, CARD_W, HZ);
    stars(ctx, rnd, 50, HZ - 8);
    const sx = CARD_W * 0.66, sy = 24, sr = 17.5;
    glow(ctx, sx, sy, 34, "rgba(153,69,255,0.55)");
    glow(ctx, sx, HZ, 26, "rgba(20,241,149,0.30)");
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, CARD_W, HZ); ctx.clip();
    const sg = ctx.createLinearGradient(0, sy - sr, 0, sy + sr);
    sg.addColorStop(0, "#C9A0FF"); sg.addColorStop(0.5, "#6A8BFF"); sg.addColorStop(1, SOL_GREEN);
    ctx.shadowColor = "rgba(153,69,255,0.9)"; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fillStyle = sg; ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = sky;
    for (let i = 0; i < 7; i++) ctx.fillRect(sx - sr - 1, sy + 1.5 + i * 2.3, sr * 2 + 2, 0.2 + i * 0.2);
    ctx.restore();
    // wireframe mountains
    const ridge = (base: number, amp: number, seed: number, x0: number, x1: number, fill: string) => {
      const r = rng(seed); ctx.beginPath(); ctx.moveTo(x0, HZ);
      for (let x = x0; x <= x1; x += 3.2) ctx.lineTo(x, HZ - base - r() * amp * (1 - Math.abs((x - (x0 + x1) / 2) / ((x1 - x0) / 2)) * 0.55));
      ctx.lineTo(x1, HZ); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = "rgba(20,241,149,0.75)"; ctx.lineWidth = 0.18; ctx.shadowColor = SOL_GREEN; ctx.shadowBlur = 1.5; ctx.stroke(); ctx.shadowBlur = 0;
    };
    ridge(2, 10, 11, -2, 44, "#0A0414"); ridge(1, 5, 23, 58, CARD_W + 2, "#0A0414");
    // floor
    const fl = ctx.createLinearGradient(0, HZ, 0, CARD_H); fl.addColorStop(0, "#1A0A38"); fl.addColorStop(1, "#05030A");
    ctx.fillStyle = fl; ctx.fillRect(0, HZ, CARD_W, CARD_H - HZ);
    const sr2 = ctx.createLinearGradient(0, HZ, 0, CARD_H); sr2.addColorStop(0, "rgba(20,241,149,0.35)"); sr2.addColorStop(1, "rgba(20,241,149,0)");
    ctx.fillStyle = sr2; ctx.fillRect(sx - 9, HZ, 18, CARD_H - HZ);
    ctx.save(); ctx.shadowColor = "rgba(153,69,255,0.8)"; ctx.shadowBlur = 1.4; ctx.lineWidth = 0.16;
    for (let k = 0; k < 9; k++) {
      const y = HZ + 0.5 + (CARD_H - HZ) * Math.pow(k / 8.2, 2);
      ctx.strokeStyle = k % 2 ? "rgba(153,69,255,0.85)" : "rgba(20,241,149,0.7)";
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CARD_W, y); ctx.stroke();
    }
    ctx.restore();
    // mark cut into the sun
    logoPath(ctx, sx - 9.2, sy - 5.8, 18.4); ctx.fillStyle = "rgba(10,6,24,0.9)"; ctx.fill();
    // text
    const tb = ctx.createLinearGradient(0, 0, 56, 0); tb.addColorStop(0, "rgba(5,3,10,0.9)"); tb.addColorStop(1, "rgba(5,3,10,0)");
    ctx.fillStyle = tb; ctx.fillRect(0, HZ, 56, CARD_H - HZ);
    badge(ctx, 9.4, 9.4);
    ctx.fillStyle = "#fff"; ctx.font = `700 6.2px ${DISPLAY_FONT}`; ctx.fillText("paperwallet", 5.4, 43.4);
    ctx.fillStyle = "rgba(20,241,149,0.9)"; ctx.font = `500 1.55px ${MONO_FONT}`; ctx.fillText("◢  SOLANA SEED PHRASE BACKUP", 5.6, 47.7);
    pill(ctx, CARD_W - 5.5, 44.2, "MAINNET", true);
    frameLine(ctx);
  }

  if (style === "circuit") {
    const rnd = rng(0xc1c017);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    for (let y = 1.2; y < CARD_H; y += 2.4) for (let x = 1.2; x < CARD_W; x += 2.4) ctx.fillRect(x, y, 0.15, 0.15);
    glow(ctx, 62, 24, 36, "rgba(153,69,255,0.30)");
    glow(ctx, 78, 46, 26, "rgba(20,241,149,0.20)");
    const chip = { x: 50, y: 12, s: 24 };
    const cxm = chip.x + chip.s / 2, cym = chip.y + chip.s / 2;
    const lg = ctx.createLinearGradient(0, 0, CARD_W, 0); lg.addColorStop(0, SOL_PURPLE); lg.addColorStop(1, SOL_GREEN);
    const DIRS = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
    ctx.save(); ctx.strokeStyle = lg; ctx.lineWidth = 0.2; ctx.lineJoin = "round"; ctx.shadowColor = "rgba(153,69,255,0.9)"; ctx.shadowBlur = 1.4;
    const sides = [{ n: 0, t: 6 }, { n: 4, t: 6 }, { n: 2, t: 6 }, { n: 6, t: 6 }];
    for (const side of sides) for (let i = 0; i < side.t; i++) {
      const f = (i + 0.7) / side.t;
      let px = side.n === 0 ? chip.x + chip.s + 0.8 : side.n === 4 ? chip.x - 0.8 : chip.x + f * chip.s;
      let py = side.n === 2 ? chip.y + chip.s + 0.8 : side.n === 6 ? chip.y - 0.8 : chip.y + f * chip.s;
      let d = side.n; ctx.beginPath(); ctx.moveTo(px, py);
      const legs = 2 + Math.floor(rnd() * 2);
      for (let l = 0; l < legs; l++) {
        const len = 3 + rnd() * 11;
        px += DIRS[d][0] * len; py += DIRS[d][1] * len; ctx.lineTo(px, py);
        d = (d + (rnd() < 0.5 ? 1 : 7)) % 8;
        if (l === legs - 2 && rnd() < 0.6) d = side.n;
      }
      ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 0.55, 0, Math.PI * 2); ctx.fillStyle = "#07090F"; ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    // chip
    ctx.save(); ctx.shadowColor = "rgba(20,241,149,0.6)"; ctx.shadowBlur = 5;
    rr(ctx, chip.x, chip.y, chip.s, chip.s, 2.2); ctx.fillStyle = "#0B0818"; ctx.fill();
    ctx.strokeStyle = lg; ctx.lineWidth = 0.4; ctx.stroke(); ctx.restore();
    ctx.fillStyle = lg;
    for (let i = 0; i < 8; i++) {
      const o = 2.2 + i * 2.8;
      ctx.fillRect(chip.x + o, chip.y - 1.3, 0.5, 1.3); ctx.fillRect(chip.x + o, chip.y + chip.s, 0.5, 1.3);
      ctx.fillRect(chip.x - 1.3, chip.y + o, 1.3, 0.5); ctx.fillRect(chip.x + chip.s, chip.y + o, 1.3, 0.5);
    }
    drawMark(ctx, cxm - 8, cym - 6.3, 16, style);
    ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.font = `700 1.4px ${MONO_FONT}`; ctx.textAlign = "center";
    ctx.fillText("ED25519", cxm, chip.y + chip.s - 2.2); ctx.textAlign = "left";
    // text zone
    const tb = ctx.createLinearGradient(0, 0, 50, 0); tb.addColorStop(0, "rgba(6,9,16,0.96)"); tb.addColorStop(0.8, "rgba(6,9,16,0.9)"); tb.addColorStop(1, "rgba(6,9,16,0)");
    ctx.fillStyle = tb; ctx.fillRect(0, 0, 50, CARD_H);
    badge(ctx, 9.4, 9.4);
    ctx.fillStyle = "#fff"; ctx.font = `700 7.2px ${DISPLAY_FONT}`; ctx.fillText("paper", 5.4, 27.2);
    const wg = ctx.createLinearGradient(5, 0, 38, 0); wg.addColorStop(0, "#B07CFF"); wg.addColorStop(1, SOL_GREEN);
    ctx.fillStyle = wg; ctx.fillText("wallet", 5.4, 34.6);
    ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.font = `500 1.55px ${MONO_FONT}`; ctx.fillText("ON-CHAIN · COLD STORAGE", 5.6, 41.2);
    pill(ctx, 11.3, 43.6, "SOL", true); pill(ctx, 21.4, 43.6, "BACKUP", false);
    frameLine(ctx, 1.5, 0.6);
  }

  if (style === "aurora") {
    ctx.save(); ctx.globalCompositeOperation = "screen";
    glow(ctx, 14, 8, 48, "rgba(153,69,255,0.95)");
    glow(ctx, 80, 48, 48, "rgba(20,241,149,0.85)");
    glow(ctx, 58, 8, 30, "rgba(0,194,255,0.55)");
    glow(ctx, 6, 50, 30, "rgba(255,61,203,0.42)");
    glow(ctx, 44, 30, 22, "rgba(90,60,255,0.5)");
    ctx.restore();
    const rnd = rng(0xa07a);
    for (let i = 0; i < 2600; i++) { ctx.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.10)"; ctx.fillRect(rnd() * CARD_W, rnd() * CARD_H, 0.13, 0.13); }
    // frosted panel
    ctx.save(); rr(ctx, 5, 5, CARD_W - 10, CARD_H - 10, 3.4); ctx.fillStyle = "rgba(8,6,22,0.34)"; ctx.fill(); ctx.clip();
    const gl = ctx.createLinearGradient(0, 0, CARD_W * 0.6, CARD_H);
    gl.addColorStop(0, "rgba(255,255,255,0.20)"); gl.addColorStop(0.4, "rgba(255,255,255,0.02)"); gl.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gl; ctx.fillRect(0, 0, CARD_W, CARD_H); ctx.restore();
    rr(ctx, 5, 5, CARD_W - 10, CARD_H - 10, 3.4);
    const bg2 = ctx.createLinearGradient(0, 0, CARD_W, CARD_H); bg2.addColorStop(0, "rgba(255,255,255,0.55)"); bg2.addColorStop(0.5, "rgba(255,255,255,0.12)"); bg2.addColorStop(1, "rgba(255,255,255,0.4)");
    ctx.strokeStyle = bg2; ctx.lineWidth = 0.22; ctx.stroke();
    // big white-ish mark
    ctx.save(); ctx.shadowColor = "rgba(255,255,255,0.45)"; ctx.shadowBlur = 6;
    const mw = 27, mx = 50, my = 12;
    const mg = ctx.createLinearGradient(mx, my, mx + mw, my + 16); mg.addColorStop(0, "#FFFFFF"); mg.addColorStop(1, "#D9C2FF");
    logoPath(ctx, mx, my, mw); ctx.fillStyle = mg; ctx.fill(); ctx.restore();
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.4)"; ctx.shadowBlur = 3;
    badge(ctx, 14.4, 14.4);
    ctx.fillStyle = "#fff"; ctx.font = `700 6.4px ${DISPLAY_FONT}`; ctx.fillText("paperwallet", 10.2, 36.4);
    ctx.restore();
    ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.font = `500 1.55px ${MONO_FONT}`; ctx.fillText("SOLANA  ·  BACKUP WALLET", 10.4, 41.2);
    pill(ctx, CARD_W - 10.4, 38.6, "MAINNET", true);
  }

  if (style === "warp") {
    const cyy = CARD_H / 2, rnd = rng(0x3a2b);
    glow(ctx, cx, cyy, 40, "rgba(153,69,255,0.35)");
    // speed lines
    for (let i = 0; i < 110; i++) {
      const a = rnd() * Math.PI * 2, r0 = 9 + rnd() * 14, r1 = r0 + 8 + rnd() * 40;
      ctx.strokeStyle = rnd() < 0.5 ? `rgba(190,140,255,${0.12 + rnd() * 0.4})` : `rgba(20,241,149,${0.10 + rnd() * 0.35})`;
      ctx.lineWidth = 0.07 + rnd() * 0.16;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0 * 1.6, cyy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1 * 1.6, cyy + Math.sin(a) * r1); ctx.stroke();
    }
    // tunnel frames
    for (let i = 0; i < 11; i++) {
      const w = 118 * Math.pow(0.72, i); if (w < 11) break;
      const h = w * (CARD_H / CARD_W), t = i / 10;
      rr(ctx, cx - w / 2, cyy - h / 2, w, h, Math.max(1, w * 0.045));
      const g = ctx.createLinearGradient(cx - w / 2, cyy + h / 2, cx + w / 2, cyy - h / 2);
      g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN);
      ctx.save(); ctx.strokeStyle = g; ctx.shadowColor = i % 2 ? "rgba(153,69,255,0.9)" : "rgba(20,241,149,0.8)"; ctx.shadowBlur = 3;
      ctx.globalAlpha = 0.95 - t * 0.55; ctx.lineWidth = 0.55 - t * 0.38; ctx.stroke(); ctx.restore();
    }
    const hole = ctx.createRadialGradient(cx, cyy, 2, cx, cyy, 17); hole.addColorStop(0, "rgba(5,3,12,1)"); hole.addColorStop(0.75, "rgba(5,3,12,0.92)"); hole.addColorStop(1, "rgba(5,3,12,0)");
    ctx.fillStyle = hole; ctx.fillRect(0, 0, CARD_W, CARD_H);
    glow(ctx, cx, cyy - 1, 15, "rgba(20,241,149,0.22)");
    ctx.save(); ctx.shadowColor = "rgba(20,241,149,0.85)"; ctx.shadowBlur = 6;
    const w = 20, mh = w * 0.155 * 3 + w * 0.085 * 2;
    const mg = ctx.createLinearGradient(cx - w / 2, cyy + mh / 2, cx + w / 2, cyy - mh / 2); mg.addColorStop(0, SOL_PURPLE); mg.addColorStop(1, SOL_GREEN);
    logoPath(ctx, cx - w / 2, cyy - mh / 2 - 1.5, w); ctx.fillStyle = mg; ctx.fill(); ctx.restore();
    const band = ctx.createLinearGradient(0, 38, 0, CARD_H); band.addColorStop(0, "rgba(5,3,12,0)"); band.addColorStop(0.35, "rgba(5,3,12,0.92)"); band.addColorStop(1, "rgba(5,3,12,0.95)");
    ctx.fillStyle = band; ctx.fillRect(0, 38, CARD_W, CARD_H - 38);
    ctx.fillStyle = "#fff"; ctx.font = `700 4.9px ${DISPLAY_FONT}`; ctx.textAlign = "center"; ctx.fillText("paperwallet", cx, 45.6);
    ctx.textAlign = "left";
    badge(ctx, 9.4, 9.4);
    pill(ctx, CARD_W - 5.5, 4.4, "MAINNET", true);
    ctx.fillStyle = "rgba(20,241,149,0.85)"; ctx.font = `500 1.5px ${MONO_FONT}`; ctx.textAlign = "center";
    ctx.fillText("SOLANA  ·  SEED PHRASE BACKUP", cx, 49.6); ctx.textAlign = "left";
    frameLine(ctx);
  }

  if (style === "minimal") {
    glow(ctx, cx - 8, CARD_H / 2 - 4, 30, "rgba(153,69,255,0.22)");
    glow(ctx, cx + 10, CARD_H / 2 + 2, 28, "rgba(20,241,149,0.12)");
    drawMark(ctx, cx - 8.5, 14.5, 17, style);
    ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.font = `500 5px ${DISPLAY_FONT}`;
    spaced(ctx, "paperwallet", cx, 41.5, 0.15);
  }

  if (style === "terminal") {
    hexRows(ctx, 0.11);
    const vg = ctx.createRadialGradient(cx, CARD_H / 2, 8, cx, CARD_H / 2, 52);
    vg.addColorStop(0, "rgba(4,8,10,0)"); vg.addColorStop(1, "rgba(4,8,10,0.92)");
    ctx.fillStyle = vg; ctx.fillRect(0, 0, CARD_W, CARD_H);
    glow(ctx, cx, 24, 26, "rgba(34,247,164,0.10)");
    scanlines(ctx, 0.28);
    drawMark(ctx, cx - 8, 12.5, 16, style);
    ctx.fillStyle = "#D9FFEF"; ctx.font = `700 4.6px ${MONO_FONT}`;
    spaced(ctx, "paperwallet", cx - 1.2, 37.2, 0.1);
    ctx.fillStyle = "#22F7A4"; ctx.fillRect(cx + 17.4, 33.6, 2.3, 3.9); // cursor
    ctx.fillStyle = "rgba(34,247,164,0.7)"; ctx.font = `500 1.6px ${MONO_FONT}`;
    ctx.textAlign = "left"; ctx.fillText("> backup_wallet.sol", 5, 49.4);
    ctx.textAlign = "right"; ctx.fillText("v1.0  [ok]", CARD_W - 5, 49.4); ctx.textAlign = "left";
    ctx.strokeStyle = "rgba(34,247,164,0.35)"; ctx.lineWidth = 0.18;
    for (const [x, y, sx, sy] of [[3.5, 3.5, 1, 1], [CARD_W - 3.5, 3.5, -1, 1], [3.5, CARD_H - 3.5, 1, -1], [CARD_W - 3.5, CARD_H - 3.5, -1, -1]] as number[][]) {
      ctx.beginPath(); ctx.moveTo(x, y + sy * 4); ctx.lineTo(x, y); ctx.lineTo(x + sx * 4, y); ctx.stroke();
    }
  }

  if (style === "holo") {
    glow(ctx, 6, 4, 40, "rgba(255,61,203,0.32)");
    glow(ctx, CARD_W - 4, 8, 36, "rgba(0,229,255,0.26)");
    glow(ctx, CARD_W - 14, CARD_H + 2, 40, "rgba(20,241,149,0.30)");
    glow(ctx, 10, CARD_H, 30, "rgba(153,69,255,0.38)");
    // iridescent frame
    const frame = (inset: number, lw: number, a: number) => {
      rr(ctx, inset, inset, CARD_W - inset * 2, CARD_H - inset * 2, 3);
      const cg = typeof ctx.createConicGradient === "function" ? ctx.createConicGradient(0.6, cx, CARD_H / 2) : null;
      const stops = ["#C58BFF", "#6FD8FF", "#2CF5A3", "#FFE27A", "#FF8AE0", "#C58BFF"];
      if (cg) { stops.forEach((s, i) => cg.addColorStop(i / 5, s)); ctx.strokeStyle = cg; } else ctx.strokeStyle = ringPaint(ctx, "holo");
      ctx.globalAlpha = a; ctx.lineWidth = lw; ctx.stroke(); ctx.globalAlpha = 1;
    };
    frame(2.2, 0.38, 0.95); frame(3.4, 0.14, 0.4);
    const r = rng(7);
    for (let i = 0; i < 14; i++) sparkle(ctx, 8 + r() * (CARD_W - 16), 8 + r() * (CARD_H - 16), 0.5 + r() * 0.9, 0.25 + r() * 0.6);
    drawMark(ctx, cx - 9, 13.5, 18, style);
    const tg = ctx.createLinearGradient(cx - 18, 0, cx + 18, 0);
    tg.addColorStop(0, "#E4CCFF"); tg.addColorStop(0.5, "#FFFFFF"); tg.addColorStop(1, "#BFFFE6");
    ctx.fillStyle = tg; ctx.font = `500 4.8px ${DISPLAY_FONT}`;
    spaced(ctx, "paperwallet", cx, 41.2, 0.5);
    drawCoin(ctx, CARD_W - 9.5, CARD_H - 9.5, 3.6);
    ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.font = `700 1.6px ${MONO_FONT}`; ctx.textAlign = "center";
    ctx.fillText("SOL", CARD_W - 9.5, CARD_H - 3.9); ctx.textAlign = "left";
  }
}

// ───────────────────────── BACK ─────────────────────────

export interface BackOpts { bits: Uint8Array }

/** the back is always the original look: it has to read cleanly on camera */
export function drawBack(c: HTMLCanvasElement, o: BackOpts) {
  const style: CardStyle = "minimal";
  const ctx = begin(c, style);
  const cx = CARD_W / 2;
  ctx.textBaseline = "alphabetic";

  // the ring: dashes & dots
  ctx.strokeStyle = ringPaint(ctx, style);
  ctx.lineWidth = LINE_T; ctx.lineCap = "round";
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
  ctx.fillStyle = ringPaint(ctx, style);
  for (const [mx, my] of MARKERS_MM) {
    ctx.beginPath();
    ctx.arc(mx, my, MARKER_R_OUT, 0, Math.PI * 2);
    ctx.arc(mx, my, MARKER_R_IN, 0, Math.PI * 2, true);
    ctx.fill("evenodd");
  }

  // centre: mark, the address, one line of instruction
  drawMark(ctx, cx - 4.5, 17, 9, style);
  ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.font = `500 3.1px ${DISPLAY_FONT}`;
  spaced(ctx, "paperwallet.online", cx, 33.6, 0.1);
  ctx.fillStyle = "rgba(255,255,255,0.36)"; ctx.font = `500 1.3px ${MONO_FONT}`;
  spaced(ctx, "show the whole card to the camera", cx, 37.4, 0.12);
}

export function canvasToGray(c: HTMLCanvasElement) {
  const img = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
  const out = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; i < img.data.length; i += 4, j++) out[j] = (img.data[i] * 77 + img.data[i + 1] * 150 + img.data[i + 2] * 29) >> 8;
  return out;
}
