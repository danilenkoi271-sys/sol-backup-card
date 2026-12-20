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
export const MONO_FONT = '"JetBrains Mono", ui-monospace, monospace';

export type CardStyle = "solana" | "minimal" | "terminal" | "holo" | "ripple";
export const STYLES: { id: CardStyle; label: string }[] = [
  { id: "solana", label: "solana" },
  { id: "holo", label: "holo" },
  { id: "terminal", label: "terminal" },
  { id: "ripple", label: "ripple" },
  { id: "minimal", label: "minimal" },
];

type Ctx = CanvasRenderingContext2D;

export function newCardCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = CARD_PX_W;
  c.height = CARD_PX_H;
  return c;
}

const BG: Record<CardStyle, string> = { solana: INK, minimal: INK, terminal: "#04080A", holo: "#07070D", ripple: "#08080E" };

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

function ripples(ctx: Ctx, maxW: number, maxH: number, alpha: number, strong: boolean) {
  const n = 13;
  for (let i = 0; i < n; i++) {
    const f = (i + 1) / n;
    const w = 12 + (maxW - 12) * f, h = w * (CARD_H / CARD_W);
    if (h > maxH) break;
    rr(ctx, CARD_W / 2 - w / 2, CARD_H / 2 - h / 2, w, h, 3 + 6 * f);
    const g = ctx.createLinearGradient(0, CARD_H, CARD_W, 0);
    g.addColorStop(0, SOL_PURPLE); g.addColorStop(1, SOL_GREEN);
    ctx.strokeStyle = g;
    ctx.globalAlpha = alpha * (strong ? Math.pow(1 - f, 1.4) + 0.05 : 1);
    ctx.lineWidth = strong ? 0.22 : 0.18;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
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

// ───────────────────────── FRONT ─────────────────────────

export function drawFront(c: HTMLCanvasElement, style: CardStyle = "minimal") {
  const ctx = begin(c, style);
  const cx = CARD_W / 2;
  ctx.textBaseline = "alphabetic";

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

  if (style === "ripple") {
    glow(ctx, cx, CARD_H / 2, 34, "rgba(153,69,255,0.20)");
    glow(ctx, cx + 4, CARD_H / 2 + 3, 22, "rgba(20,241,149,0.14)");
    ripples(ctx, 128, 90, 0.55, true);
    // knock out the middle so the logo sits in calm space
    const k = ctx.createRadialGradient(cx, CARD_H / 2 - 1, 4, cx, CARD_H / 2 - 1, 17);
    k.addColorStop(0, "rgba(8,8,14,0.96)"); k.addColorStop(1, "rgba(8,8,14,0)");
    ctx.fillStyle = k; ctx.fillRect(0, 0, CARD_W, CARD_H);
    drawMark(ctx, cx - 7, 17, 14, style);
    ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.font = `500 3.6px ${DISPLAY_FONT}`;
    spaced(ctx, "paperwallet", cx, 38.6, 0.3);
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
