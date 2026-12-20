# SOL Backup Card

Make (and read) an encrypted Solana backup-wallet card. 100% client-side — no backend, no database.

- `/`      **Card studio**: generates a wallet in the browser, encrypts the key with your passphrase, draws the card (front + back), self-checks it, exports 300 dpi PNGs.
- `/scan`  **Decoder** (the tiny QR on the card points here): camera or photo upload → reads the dot panel → passphrase → wallet.

## How the dots work
passphrase → PBKDF2-SHA256 (600k rounds) → AES-256-GCM over the 32-byte seed → 77 bytes
→ +16 bytes Reed–Solomon → 744 bits laid out on a 28×28 grid (bright dot = 1, faint ghost dot = 0),
with four ring-shaped corner markers so the camera can un-skew the photo.
The panel is ciphertext: without the passphrase it is indistinguishable from noise.

## Run / deploy
```
npm install
npm run dev      # http://localhost:8080
npm test         # reed-solomon + dot-code round-trips (skewed, rotated, noisy)
npm run build
```
Lovable: Vite + React + TypeScript + Tailwind, SPA routes `/` and `/scan`. Camera access needs HTTPS (Lovable's published URL is HTTPS).
After publishing, open `/`, put the published `/scan` address in the "decoder site address" box, then create the card.
