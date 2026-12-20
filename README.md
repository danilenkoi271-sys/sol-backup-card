# paperwallet

A credit-card-sized paper backup for a Solana wallet. The seed phrase is printed as a ring of morse-style
dashes around the edge of the card; the site reads the whole card with the camera and plays the phrase back. The card just has the address printed on it: paperwallet.online.

- `/`      **make** — type your seed phrase (it stays in your browser), get the front/back PNGs (300 dpi, 85.6 × 54 mm).
- `/scan`  **scan** — camera or photo upload. Outlines the card, lights up the ring, flies it into the middle and re-forms it as the words.

## Format
No passphrase: **the card is the key.** Entropy of the BIP-39 phrase (16 or 32 bytes) + 3 header bytes, plus 28 bytes of
Reed–Solomon parity (survives ~14 damaged bytes), written as 504 bits onto two tracks of 0.8 mm slots (lit = 1).
Four ring-shaped corner marks let the camera un-skew the card. Address derivation is SLIP-0010 ed25519,
`m/44'/501'/0'/0'` (Phantom / Solflare / Backpack) or the older `m/44'/501'/0'`; the studio shows the address so you
can compare it with your wallet before printing.

## Dev
```
npm install
npm run dev     # http://localhost:8080
npm test
npm run build
```
Vite + React + TypeScript + Tailwind, no backend. The camera needs HTTPS (any published host).
