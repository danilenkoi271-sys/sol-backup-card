import { describe, it, expect } from "vitest";
import { N, DATA_CELLS, MARKER_CENTERS, MARKER_RADIUS, DOT_RADIUS, isMarkerCell, payloadToCells, decodeGray, homography, project } from "./dots";
import { encryptSeed, decryptSeed, PAYLOAD_LEN } from "./crypto";

// tiny software renderer: panel seen through a homography, with blur + noise
function render(bits: Uint8Array, W: number, H: number, quad: [number, number][], blur = 1, noise = 12, ghost = 0.1, table = 14) {
  const toImg = homography(MARKER_CENTERS, quad)!;
  // quad passed are marker centres in image; build inverse
  const toGrid = homography(quad, MARKER_CENTERS)!;
  void toImg;
  const bitAt = new Map<string, number>();
  DATA_CELLS.forEach(([x, y], i) => bitAt.set(`${x},${y}`, bits[i]));
  const img = new Float32Array(W * H).fill(table);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [u, v] = project(toGrid, x, y);
      if (table !== 14 && u > -3 && v > -3 && u < N + 3 && v < N + 3) img[y * W + x] = 14; // dark card on a bright table
      if (u < 0 || v < 0 || u >= N || v >= N) continue;
      const cx = Math.floor(u), cy = Math.floor(v);
      const d = Math.hypot(u - cx - 0.5, v - cy - 0.5);
      if (isMarkerCell(cx, cy)) {
        const m = MARKER_CENTERS.find(([mx, my]) => Math.hypot(u - mx, v - my) < MARKER_RADIUS);
        if (m) img[y * W + x] = 210;
      } else if (d < DOT_RADIUS) {
        img[y * W + x] = bitAt.get(`${cx},${cy}`) ? 200 : 14 + 220 * ghost;
      }
    }
  // box blur
  let cur = img;
  for (let b = 0; b < blur; b++) {
    const next = new Float32Array(W * H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      let s = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += cur[(y + dy) * W + x + dx];
      next[y * W + x] = s / 9;
    }
    cur = next;
  }
  const out = new Uint8Array(W * H);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, cur[i] + (Math.random() - 0.5) * 2 * noise));
  return out;
}

const rot = (pts: [number, number][], k: number) => pts.map((_, i) => pts[(i + k) % 4]);

describe("dot code", () => {
  it("encrypts, draws, photographs, decodes, decrypts", async () => {
    const seed = crypto.getRandomValues(new Uint8Array(32));
    const payload = await encryptSeed(seed, "CORRECT-HORSE-1234");
    expect(payload.length).toBe(PAYLOAD_LEN);
    const bits = payloadToCells(payload);

    const cases: [number, number][][] = [
      [[200, 120], [760, 140], [740, 700], [180, 680]], // mild perspective
      [[300, 100], [800, 260], [640, 760], [120, 560]], // rotated ~20°
      [[250, 200], [700, 130], [790, 650], [160, 720]], // stronger skew
    ];
    for (const quad of cases) {
      for (const k of [0, 1, 2, 3]) {
        const gray = render(bits, 960, 840, rot(quad, k));
        const got = decodeGray(gray, 960, 840);
        expect(got, `quad ${JSON.stringify(quad)} rot ${k}`).not.toBeNull();
        expect(Array.from(got!)).toEqual(Array.from(payload));
      }
    }
    const back = await decryptSeed(payload, "CORRECT-HORSE-1234");
    expect(Array.from(back!)).toEqual(Array.from(seed));
    expect(await decryptSeed(payload, "wrong")).toBeNull();
  }, 60000);

  it("survives blur+noise and flipped bits", async () => {
    const payload = crypto.getRandomValues(new Uint8Array(PAYLOAD_LEN)); payload[0] = 1;
    const bits = payloadToCells(payload);
    const gray = render(bits, 800, 800, [[120, 100], [700, 130], [680, 690], [100, 660]], 2, 25);
    const got = decodeGray(gray, 800, 800);
    expect(got && Array.from(got)).toEqual(Array.from(payload));
  });

  it("works with a bright table around a dark card", async () => {
    const payload = crypto.getRandomValues(new Uint8Array(PAYLOAD_LEN)); payload[0] = 1;
    const bits = payloadToCells(payload);
    // card = dark rect behind the panel, table = bright
    const quad: [number, number][] = [[260, 200], [700, 170], [720, 640], [240, 660]];
    const W = 960, H = 840;
    const gray = render(bits, W, H, quad, 1, 10, 0.1, 190);
    const got = decodeGray(gray, W, H);
    expect(got && Array.from(got)).toEqual(Array.from(payload));
  });

  it("returns null for garbage", () => {
    const g = new Uint8Array(500 * 500).map(() => Math.random() * 255);
    expect(decodeGray(g, 500, 500)).toBeNull();
  });
});
