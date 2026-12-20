import { describe, it, expect } from "vitest";
import { rsEncode, rsDecode } from "./rs";

function rnd(n: number) {
  const a = new Uint8Array(n);
  for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
  return a;
}

describe("reed-solomon", () => {
  it("round trips clean data", () => {
    const d = rnd(77);
    const cw = rsEncode(d, 16);
    expect(cw.length).toBe(93);
    expect(Array.from(rsDecode(cw, 16)!.slice(0, 77))).toEqual(Array.from(d));
  });
  it("corrects up to 8 byte errors, many random trials", () => {
    for (let t = 0; t < 300; t++) {
      const d = rnd(77);
      const cw = rsEncode(d, 16);
      const bad = Uint8Array.from(cw);
      const k = 1 + (t % 8);
      const used = new Set<number>();
      while (used.size < k) used.add(Math.floor(Math.random() * 93));
      used.forEach((i) => (bad[i] ^= 1 + Math.floor(Math.random() * 255)));
      const out = rsDecode(bad, 16);
      expect(out).not.toBeNull();
      expect(Array.from(out!.slice(0, 77))).toEqual(Array.from(d));
    }
  });
  it("rejects heavy corruption", () => {
    let wrongAccepted = 0;
    for (let t = 0; t < 200; t++) {
      const d = rnd(77);
      const bad = Uint8Array.from(rsEncode(d, 16));
      for (let i = 0; i < 30; i++) bad[i * 3] ^= 1 + Math.floor(Math.random() * 255);
      const out = rsDecode(bad, 16);
      if (out && Array.from(out.slice(0, 77)).join() !== Array.from(d).join()) wrongAccepted++;
    }
    expect(wrongAccepted).toBe(0);
  });
});
