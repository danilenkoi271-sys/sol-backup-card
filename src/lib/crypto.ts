// Passphrase encryption for the 32-byte wallet seed.
// PBKDF2-SHA256 (600k rounds) -> AES-256-GCM. Everything runs in the browser.

export const VERSION = 1;
export const PAYLOAD_LEN = 1 + 16 + 12 + 32 + 16; // version | salt | iv | ciphertext | gcm tag  = 77
const ITERATIONS = 600_000;

const enc = new TextEncoder();
const bs = (u: Uint8Array) => u as unknown as BufferSource;

export function normalizePassphrase(p: string) {
  return p.normalize("NFKC").trim().replace(/\s+/g, " ");
}

async function deriveKey(passphrase: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", bs(enc.encode(normalizePassphrase(passphrase))), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: bs(salt), iterations: ITERATIONS, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptSeed(seed: Uint8Array, passphrase: string): Promise<Uint8Array> {
  if (seed.length !== 32) throw new Error("seed must be 32 bytes");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: bs(iv), additionalData: bs(Uint8Array.of(VERSION)) }, key, bs(seed)),
  );
  const out = new Uint8Array(PAYLOAD_LEN);
  out[0] = VERSION;
  out.set(salt, 1);
  out.set(iv, 17);
  out.set(ct, 29);
  return out;
}

/** returns the seed, or null if the passphrase is wrong / data damaged */
export async function decryptSeed(payload: Uint8Array, passphrase: string): Promise<Uint8Array | null> {
  if (payload.length !== PAYLOAD_LEN || payload[0] !== VERSION) return null;
  try {
    const salt = payload.slice(1, 17);
    const iv = payload.slice(17, 29);
    const ct = payload.slice(29);
    const key = await deriveKey(passphrase, salt);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bs(iv), additionalData: bs(Uint8Array.of(VERSION)) }, key, bs(ct));
    return new Uint8Array(pt);
  } catch {
    return null;
  }
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 symbols, no lookalikes
/** 4 groups x 4 chars = 80 bits of entropy */
export function generatePassphrase(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const chars = Array.from(bytes, (b) => ALPHABET[b & 31]);
  return [0, 4, 8, 12].map((i) => chars.slice(i, i + 4).join("")).join("-");
}

export function passphraseStrength(p: string): { label: string; ok: boolean } {
  const n = normalizePassphrase(p);
  if (n.length < 8) return { label: "Too short (8+ characters)", ok: false };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(n)).length;
  const bits = n.length * Math.log2(Math.max(2, classes * 16));
  if (n.length >= 16 || bits > 70) return { label: "Strong", ok: true };
  if (bits > 50) return { label: "Okay, but longer is safer", ok: true };
  return { label: "Weak — anyone with the card could guess it", ok: false };
}
