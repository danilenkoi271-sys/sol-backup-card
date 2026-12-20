import nacl from "tweetnacl";
import bs58 from "bs58";

export interface Wallet {
  seed: Uint8Array;
  address: string;
  secretBase58: string; // 64-byte keypair, the format Phantom / Solflare import
  secretJson: string; // Solana CLI keypair.json format
}

export function walletFromSeed(seed: Uint8Array): Wallet {
  const kp = nacl.sign.keyPair.fromSeed(seed);
  return {
    seed,
    address: bs58.encode(kp.publicKey),
    secretBase58: bs58.encode(kp.secretKey),
    secretJson: JSON.stringify(Array.from(kp.secretKey)),
  };
}

export function newWallet(): Wallet {
  return walletFromSeed(crypto.getRandomValues(new Uint8Array(32)));
}

/** accepts the 64-byte base58 secret key (Phantom export) or a JSON byte array */
export function walletFromSecret(input: string): Wallet | null {
  try {
    const t = input.trim();
    const bytes = t.startsWith("[") ? Uint8Array.from(JSON.parse(t) as number[]) : bs58.decode(t);
    if (bytes.length !== 64) return null;
    const w = walletFromSeed(bytes.slice(0, 32));
    const pub = nacl.sign.keyPair.fromSecretKey(bytes).publicKey;
    return bs58.encode(pub) === w.address ? w : null;
  } catch {
    return null;
  }
}

export function shortAddress(a: string) {
  return `${a.slice(0, 4)}…${a.slice(-4)}`;
}

/** SOL balance via the public RPC; null when unreachable (public RPC is rate limited) */
export async function getBalanceSol(address: string): Promise<number | null> {
  try {
    const res = await fetch("https://api.mainnet-beta.solana.com", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBalance", params: [address] }),
    });
    const j = await res.json();
    return typeof j?.result?.value === "number" ? j.result.value / 1e9 : null;
  } catch {
    return null;
  }
}
