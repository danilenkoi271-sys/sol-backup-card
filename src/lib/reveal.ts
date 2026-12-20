// "Almost AR": outline the card on the live feed, light up the ring, then fly every dash into the
// middle and re-form them as the seed phrase.

import { CARD_H, CARD_W, runsOf, project, type Pt } from "./ring";

const PURPLE = [153, 69, 255], GREEN = [20, 241, 149];
const mix = (t: number) => PURPLE.map((p, i) => Math.round(p + (GREEN[i] - p) * Math.min(1, Math.max(0, t))));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

// ───────── live outline while hunting for the card ─────────

export function drawLive(ctx: CanvasRenderingContext2D, quad: Pt[] | null, t: number, clear = true) {
  const { width: w, height: h } = ctx.canvas;
  if (clear) ctx.clearRect(0, 0, w, h);
  if (!quad) return;
  const u = Math.max(w, h) / 900;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(20,241,149,0.9)";
  ctx.shadowColor = "rgba(20,241,149,0.7)";
  ctx.shadowBlur = 14 * u;
  ctx.lineWidth = 2 * u;
  // corner brackets, pulled in towards the centre a touch so they hug the card
  const cx = quad.reduce((s, p) => s + p[0], 0) / 4, cy = quad.reduce((s, p) => s + p[1], 0) / 4;
  quad.forEach((p, i) => {
    const prev = quad[(i + 3) % 4], next = quad[(i + 1) % 4];
    const a = [prev[0] - p[0], prev[1] - p[1]], b = [next[0] - p[0], next[1] - p[1]];
    const la = Math.hypot(a[0], a[1]), lb = Math.hypot(b[0], b[1]);
    const f = 0.16;
    ctx.beginPath();
    ctx.moveTo(p[0] + a[0] * f, p[1] + a[1] * f);
    ctx.lineTo(p[0], p[1]);
    ctx.lineTo(p[0] + b[0] * f, p[1] + b[1] * f);
    ctx.stroke();
    void la; void lb; void cx; void cy;
  });
  // faint outline + scan line
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  quad.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  ctx.stroke();
  ctx.globalAlpha = 0.7;
  const f = (Math.sin(t / 380) + 1) / 2;
  const l = [quad[0][0] + (quad[3][0] - quad[0][0]) * f, quad[0][1] + (quad[3][1] - quad[0][1]) * f];
  const r = [quad[1][0] + (quad[2][0] - quad[1][0]) * f, quad[1][1] + (quad[2][1] - quad[1][1]) * f];
  ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(r[0], r[1]); ctx.stroke();
  ctx.restore();
}

// ───────── the reveal ─────────

function layoutWords(words: string[], w: number, h: number) {
  const n = words.length;
  const cols = w >= h ? (n === 12 ? 4 : 6) : n === 12 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const areaW = w * 0.86, areaH = Math.min(h * 0.7, w * 0.62 * (rows / cols) * 1.6);
  const cw = areaW / cols, ch = areaH / rows;
  const longest = Math.max(...words.map((x) => x.length)) + 3;
  const font = Math.max(10, Math.min(ch * 0.4, cw / (longest * 0.6)));
  const x0 = (w - areaW) / 2, y0 = (h - areaH) / 2;
  return (ctx: CanvasRenderingContext2D, color: string | CanvasGradient, numColor: string) => {
    ctx.textBaseline = "middle";
    words.forEach((word, i) => {
      const x = x0 + (i % cols) * cw + cw * 0.04, y = y0 + Math.floor(i / cols) * ch + ch / 2;
      ctx.font = `500 ${font * 0.55}px "JetBrains Mono", monospace`;
      ctx.fillStyle = numColor;
      ctx.fillText(String(i + 1).padStart(2, "0"), x, y);
      ctx.font = `500 ${font}px "Space Grotesk", system-ui, sans-serif`;
      ctx.fillStyle = color;
      ctx.fillText(word, x + font * 1.35, y);
    });
  };
}

interface P { sx: number; sy: number; ang: number; len: number; tx: number; ty: number; R: number; th: number; a: number; delay: number; bend: number; col: number[]; w: number }

export interface RevealOpts {
  canvas: HTMLCanvasElement; // same pixel size as `frame`
  frame: CanvasImageSource;
  H: number[]; // card-mm → canvas px
  quad: Pt[];
  bits: Uint8Array;
  words: string[];
  onDone?: () => void;
}

export function playReveal(o: RevealOpts): () => void {
  const { canvas, frame, H } = o;
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  const u = Math.max(w, h) / 900;

  const runs = runsOf(o.bits).map((r) => ({ ...r, A: project(H, r.a[0], r.a[1]), B: project(H, r.b[0], r.b[1]) }));
  const C = project(H, CARD_W / 2, CARD_H / 2);

  // particles: each lit slot becomes a few little pieces so the dashes can dissolve
  const KIDS = 5;
  const parts: P[] = [];
  for (const r of runs) {
    const dx = r.B[0] - r.A[0], dy = r.B[1] - r.A[1];
    const L = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const n = r.slots * KIDS;
    const mmx = (r.a[0] + r.b[0]) / 2, mmy = (r.a[1] + r.b[1]) / 2;
    const col = mix((mmx / CARD_W + 1 - mmy / CARD_H) / 2);
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      parts.push({
        sx: r.A[0] + dx * f, sy: r.A[1] + dy * f, ang, len: L / n,
        tx: 0, ty: 0, R: (10 + Math.random() * 70) * u, th: Math.random() * Math.PI * 2,
        a: r.mid, delay: Math.random() * 220, bend: (Math.random() - 0.5) * 1.6, col, w: 1.5 * u,
      });
    }
  }

  // targets: pixels of the words
  const off = document.createElement("canvas");
  off.width = w; off.height = h;
  const octx = off.getContext("2d", { willReadFrequently: true })!;
  const draw = layoutWords(o.words, w, h);
  draw(octx, "#fff", "#fff");
  const data = octx.getImageData(0, 0, w, h).data;
  const cand: number[] = [];
  const stride = Math.max(1, Math.round(u * 1.2));
  for (let y = 0; y < h; y += stride) for (let x = 0; x < w; x += stride) if (data[(y * w + x) * 4 + 3] > 120) cand.push(x, y);
  for (let i = cand.length / 2 - 1; i > 0; i--) { // shuffle pairs
    const j = (Math.random() * (i + 1)) | 0;
    [cand[2 * i], cand[2 * j]] = [cand[2 * j], cand[2 * i]];
    [cand[2 * i + 1], cand[2 * j + 1]] = [cand[2 * j + 1], cand[2 * i + 1]];
  }
  const nT = cand.length / 2;
  parts.forEach((p, i) => { p.tx = cand[2 * (i % nT)]; p.ty = cand[2 * (i % nT) + 1]; });

  const T_SWEEP = 1500, T_FLY = 1350, T_SWIRL = 800, T_FORM = 1400, T_HOLD = 800;
  const t1 = T_SWEEP, t2 = t1 + T_FLY, t3 = t2 + T_SWIRL, t4 = t3 + T_FORM, t5 = t4 + T_HOLD;
  const swirlPos = (p: P, t: number): Pt => {
    const th = p.th + (t / 1000) * 2.4;
    const R = p.R * (1 + 0.12 * Math.sin(t / 180 + p.th));
    return [C[0] + R * Math.cos(th), C[1] + R * Math.sin(th)];
  };

  const textGrad = ctx.createLinearGradient(w * 0.2, h * 0.8, w * 0.8, h * 0.2);
  textGrad.addColorStop(0, "#c9a8ff"); textGrad.addColorStop(1, "#8dfbd0");

  let raf = 0, start = 0, finished = false;
  const frameFn = (now: number) => {
    if (!start) start = now;
    const t = now - start;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#0A0A0F";
    ctx.fillRect(0, 0, w, h);

    // dimmed live frame
    const frameAlpha = t < t1 ? 1 - 0.45 * ease(clamp01(t / 500)) : Math.max(0, 0.55 * (1 - ease(clamp01((t - t1) / T_FLY))));
    if (frameAlpha > 0.001) { ctx.globalAlpha = frameAlpha; ctx.drawImage(frame, 0, 0, w, h); ctx.globalAlpha = 1; }

    // outline of the card
    const quadAlpha = t < t1 ? 1 : Math.max(0, 1 - (t - t1) / 500);
    if (quadAlpha > 0) {
      ctx.save(); ctx.globalAlpha = quadAlpha;
      drawLive(ctx, o.quad, t, false);
      ctx.restore();
    }

    ctx.lineCap = "round";
    if (t < t1) {
      // radar sweep around the ring, lighting each dash as it passes
      const head = clamp01(t / (T_SWEEP * 0.85));
      const phi = head * Math.PI * 2;
      const dirx = Math.sin(phi), diry = -Math.cos(phi);
      const tmax = Math.min(dirx ? (CARD_W / 2) / Math.abs(dirx) : 1e9, diry ? (CARD_H / 2) / Math.abs(diry) : 1e9);
      const E = project(H, CARD_W / 2 + dirx * tmax, CARD_H / 2 + diry * tmax);
      const lg = ctx.createLinearGradient(C[0], C[1], E[0], E[1]);
      lg.addColorStop(0, "rgba(20,241,149,0)"); lg.addColorStop(1, "rgba(20,241,149,0.85)");
      if (head < 1) { ctx.strokeStyle = lg; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(C[0], C[1]); ctx.lineTo(E[0], E[1]); ctx.stroke(); }
      for (const r of runs) {
        const since = (head - r.mid) * T_SWEEP;
        const lit = since >= 0;
        const k = lit ? clamp01(1 - since / 700) : 0; // fresh flash fades to steady glow
        const col = mix(((r.a[0] + r.b[0]) / 2 / CARD_W + 1 - (r.a[1] + r.b[1]) / 2 / CARD_H) / 2);
        ctx.lineWidth = (lit ? 2.6 : 1.6) * u;
        ctx.strokeStyle = lit ? `rgba(${col[0]},${col[1]},${col[2]},1)` : "rgba(255,255,255,0.28)";
        ctx.shadowColor = lit ? `rgba(${col[0]},${col[1]},${col[2]},${0.55 + 0.4 * k})` : "transparent";
        ctx.shadowBlur = lit ? (8 + 14 * k) * u : 0;
        ctx.beginPath(); ctx.moveTo(r.A[0], r.A[1]); ctx.lineTo(r.B[0], r.B[1]); ctx.stroke();
      }
      ctx.shadowBlur = 0;
    } else if (t < t5) {
      ctx.globalCompositeOperation = "lighter";
      const fade = t < t4 ? 1 : 1 - ease(clamp01((t - t4) / T_HOLD));
      for (const p of parts) {
        let x: number, y: number, len: number;
        if (t < t2) {
          const tt = clamp01((t - t1 - p.a * 300 - p.delay) / (T_FLY - 520));
          const e = ease(tt);
          const end = swirlPos(p, 0);
          const mx = (p.sx + end[0]) / 2 + (-(end[1] - p.sy)) * 0.3 * p.bend;
          const my = (p.sy + end[1]) / 2 + (end[0] - p.sx) * 0.3 * p.bend;
          x = (1 - e) * (1 - e) * p.sx + 2 * (1 - e) * e * mx + e * e * end[0];
          y = (1 - e) * (1 - e) * p.sy + 2 * (1 - e) * e * my + e * e * end[1];
          len = p.len * (1 - e) + 0.01;
        } else if (t < t3) {
          [x, y] = swirlPos(p, t - t2); len = 0.01;
        } else {
          const from = swirlPos(p, t3 - t2);
          const e = ease(clamp01((t - t3 - (p.delay * 1.4)) / (T_FORM - 330)));
          x = from[0] + (p.tx - from[0]) * e; y = from[1] + (p.ty - from[1]) * e; len = 0.01;
        }
        ctx.strokeStyle = `rgba(${p.col[0]},${p.col[1]},${p.col[2]},${0.95 * fade})`;
        ctx.lineWidth = p.w * (t < t2 ? 1.5 : 1);
        const hx = Math.cos(p.ang) * len / 2, hy = Math.sin(p.ang) * len / 2;
        ctx.beginPath(); ctx.moveTo(x - hx, y - hy); ctx.lineTo(x + hx, y + hy); ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
    }

    // crisp words
    if (t >= t4) {
      ctx.globalAlpha = ease(clamp01((t - t4) / T_HOLD));
      draw(ctx, textGrad, "rgba(255,255,255,0.35)");
      ctx.globalAlpha = 1;
    }

    if (t < t5) raf = requestAnimationFrame(frameFn);
    else if (!finished) { finished = true; o.onDone?.(); }
  };
  raf = requestAnimationFrame(frameFn);
  return () => cancelAnimationFrame(raf);
}
