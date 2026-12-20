// Reed–Solomon over GF(256) (poly 0x11d, roots α^0..α^(nsym-1)).
// Lets a slightly smudged / blurry photo of the dot panel still decode.

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

const mul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);
const div = (a: number, b: number) => (a === 0 ? 0 : EXP[(LOG[a] + 255 - LOG[b]) % 255]);
const inv = (a: number) => EXP[255 - LOG[a]];

/** generator polynomial, ascending powers */
function generator(nsym: number): number[] {
  let g = [1];
  for (let i = 0; i < nsym; i++) {
    // multiply by (x + α^i)
    const next = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) {
      next[j + 1] ^= g[j];
      next[j] ^= mul(g[j], EXP[i]);
    }
    g = next;
  }
  return g;
}

export function rsEncode(data: Uint8Array, nsym: number): Uint8Array {
  const g = generator(nsym); // ascending, g[nsym] === 1
  const out = new Uint8Array(data.length + nsym);
  out.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = out[i];
    if (coef !== 0) {
      for (let j = 1; j <= nsym; j++) out[i + j] ^= mul(g[nsym - j], coef);
    }
  }
  out.set(data); // systematic: data first, parity after
  return out;
}

function syndromes(msg: Uint8Array, nsym: number): number[] {
  const s: number[] = [];
  for (let j = 0; j < nsym; j++) {
    let y = 0;
    const a = EXP[j];
    for (let i = 0; i < msg.length; i++) y = mul(y, a) ^ msg[i];
    s.push(y);
  }
  return s;
}

/** Returns the corrected codeword (data+parity) or null if unrecoverable. */
export function rsDecode(received: Uint8Array, nsym: number): Uint8Array | null {
  const n = received.length;
  const msg = Uint8Array.from(received);
  const S = syndromes(msg, nsym);
  if (S.every((v) => v === 0)) return msg;

  // Berlekamp–Massey (ascending polynomials)
  let C = [1];
  let B = [1];
  let L = 0;
  let m = 1;
  let b = 1;
  for (let k = 0; k < nsym; k++) {
    let d = S[k];
    for (let i = 1; i <= L; i++) d ^= mul(C[i] ?? 0, S[k - i]);
    if (d === 0) {
      m++;
    } else {
      const T = C.slice();
      const coef = div(d, b);
      const need = B.length + m;
      while (C.length < need) C.push(0);
      for (let i = 0; i < B.length; i++) C[i + m] ^= mul(coef, B[i]);
      if (2 * L <= k) {
        L = k + 1 - L;
        B = T;
        b = d;
        m = 1;
      } else {
        m++;
      }
    }
  }
  while (C.length > 1 && C[C.length - 1] === 0) C.pop();
  if (L > nsym / 2 || C.length - 1 !== L) return null;

  // Chien search: error at codeword index i has power p = n-1-i, X = α^p, root Λ(X^-1)=0
  const evalPoly = (poly: number[], x: number) => {
    let y = 0;
    for (let i = poly.length - 1; i >= 0; i--) y = mul(y, x) ^ poly[i];
    return y;
  };
  const positions: number[] = [];
  for (let p = 0; p < n; p++) {
    const xInv = EXP[(255 - (p % 255)) % 255];
    if (evalPoly(C, xInv) === 0) positions.push(n - 1 - p);
  }
  if (positions.length !== L) return null;

  // Ω(x) = S(x)Λ(x) mod x^nsym
  const omega = new Array(nsym).fill(0);
  for (let i = 0; i < nsym; i++) {
    for (let j = 0; j < C.length && i + j < nsym; j++) omega[i + j] ^= mul(S[i], C[j]);
  }
  // Λ'(x): odd terms in characteristic 2
  const dLambda: number[] = [];
  for (let i = 1; i < C.length; i += 2) {
    dLambda[i - 1] = C[i];
  }
  for (let k = 0; k < dLambda.length; k++) dLambda[k] = dLambda[k] ?? 0;

  for (const idx of positions) {
    const p = n - 1 - idx;
    const X = EXP[p % 255];
    const xInv = inv(X);
    const den = evalPoly(dLambda, xInv);
    if (den === 0) return null;
    const e = mul(X, div(evalPoly(omega, xInv), den)); // fcr = 0
    msg[idx] ^= e;
  }
  if (!syndromes(msg, nsym).every((v) => v === 0)) return null;
  return msg;
}
