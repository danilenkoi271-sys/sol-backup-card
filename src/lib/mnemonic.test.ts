import { describe, it, expect } from "vitest";
import { slip10, addressOf, isValidPhrase, phraseToEntropy, entropyToPhrase } from "./mnemonic";

const hex = (u: Uint8Array) => Array.from(u, (b) => b.toString(16).padStart(2, "0")).join("");

describe("mnemonic", () => {
  it("matches SLIP-0010 ed25519 test vector 1", () => {
    const seed = Uint8Array.from(Buffer.from("000102030405060708090a0b0c0d0e0f", "hex"));
    expect(hex(slip10(seed, [0]))).toBe("68e0fe46dfb67e368c75379acec591dad19df3cde26e63b93a8e704f1dade7a3");
    expect(hex(slip10(seed, [0, 1]))).toBe("b1d0bad404bf35da785a64ca1ac54b2617211d2777696fbffaf208f746ae84f2");
  });
  it("derives the well-known Phantom address for the 'abandon … about' phrase", () => {
    const p = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
    expect(addressOf(p, 0)).toBe("HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk");
    expect(isValidPhrase(p)).toBe(true);
  });
  it("entropy round trip, 12 and 24 words", () => {
    for (const p of [
      "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
      "legal winner thank year wave sausage worth useful legal winner thank year wave sausage worth useful legal winner thank year wave sausage worth title",
    ]) {
      expect(isValidPhrase(p)).toBe(true);
      expect(entropyToPhrase(phraseToEntropy(p))).toBe(p);
    }
    expect(isValidPhrase("abandon abandon abandon")).toBe(false);
  });
});
