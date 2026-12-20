import { entropyToMnemonic, generateMnemonic, mnemonicToEntropy, mnemonicToSeedSync, validateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha512 } from "@noble/hashes/sha2.js";
import nacl from "tweetnacl";
import bs58 from "bs58";

/** 0 = Phantom / Solflare / Backpack: m/44'/501'/0'/0'   1 = older Sollet-style: m/44'/501'/0' */
export type PathCode = 0 | 1;
export const PATHS: Record<PathCode, number[]> = { 0: [44, 501, 0, 0], 1: [44, 501, 0] };

const te = new TextEncoder();

/** SLIP-0010 ed25519, hardened-only derivation */
export function slip10(seed: Uint8Array, path: number[]): Uint8Array {
  let I = hmac(sha512, te.encode("ed25519 seed"), seed);
  let k = I.slice(0, 32), c = I.slice(32);
  for (const idx of path) {
    const data = new Uint8Array(37);
    data.set(k, 1);
    new DataView(data.buffer).setUint32(33, (idx | 0x80000000) >>> 0, false);
    I = hmac(sha512, c, data);
    k = I.slice(0, 32); c = I.slice(32);
  }
  return k;
}

export function normalizePhrase(s: string) {
  return s.normalize("NFKD").toLowerCase().trim().split(/\s+/).filter(Boolean).join(" ");
}

export function isValidPhrase(s: string) {
  const p = normalizePhrase(s);
  const n = p.split(" ").length;
  return (n === 12 || n === 24) && validateMnemonic(p, wordlist);
}

export function addressOf(phrase: string, path: PathCode): string {
  const seed = mnemonicToSeedSync(normalizePhrase(phrase));
  const k = slip10(seed, PATHS[path]);
  return bs58.encode(nacl.sign.keyPair.fromSeed(k).publicKey);
}

export const newPhrase = () => generateMnemonic(wordlist, 128);
export const phraseToEntropy = (p: string) => mnemonicToEntropy(normalizePhrase(p), wordlist);
export const entropyToPhrase = (e: Uint8Array) => entropyToMnemonic(e, wordlist);
