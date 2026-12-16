// Shared by the PDA inspector page and test/pda.test.js: program-derived address derivation.
// A PDA is sha256(seeds || bump || programId || "ProgramDerivedAddress") for the first bump
// (255 down to 0) whose hash is NOT a valid ed25519 point, so no private key exists for it.
// Everything runs locally; nothing is sent anywhere.
(() => {
  const A = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const MARKER = new TextEncoder().encode("ProgramDerivedAddress");
  const MAX_SEEDS = 16; // Solana allows 16 seeds including the bump.
  const MAX_SEED_LEN = 32;

  function b58encode(bytes) {
    let n = 0n, s = "";
    for (const b of bytes) n = n * 256n + BigInt(b);
    while (n > 0n) { s = A[Number(n % 58n)] + s; n /= 58n; }
    for (const b of bytes) { if (b) break; s = "1" + s; }
    return s;
  }
  function b58decode(str) {
    let n = 0n; const out = [];
    for (const c of str) { const i = A.indexOf(c); if (i < 0) return null; n = n * 58n + BigInt(i); }
    while (n > 0n) { out.unshift(Number(n % 256n)); n /= 256n; }
    for (const c of str) { if (c !== "1") break; out.unshift(0); }
    return Uint8Array.from(out);
  }
  const isAddress = (s) => typeof s === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) && b58decode(s)?.length === 32;

  // --- ed25519 point check (is this 32-byte hash on the curve?) ---
  const P = (1n << 255n) - 19n;
  const D = (-121665n * modInv(121666n)) % P; // curve constant d = -121665/121666 mod p
  function modInv(a) {
    let [oldR, r] = [((a % P) + P) % P, P], [oldS, s] = [1n, 0n];
    while (r) { const q = oldR / r; [oldR, r] = [r, oldR - q * r]; [oldS, s] = [s, oldS - q * s]; }
    return ((oldS % P) + P) % P;
  }
  const modPow = (b, e) => { let r = 1n; b = ((b % P) + P) % P; while (e) { if (e & 1n) r = (r * b) % P; b = (b * b) % P; e >>= 1n; } return r; };

  // Compressed ed25519 point: little-endian y with the sign of x in the top bit.
  // On the curve iff x^2 = (y^2 - 1) / (d*y^2 + 1) has a solution mod p.
  function isOnCurve(bytes) {
    if (!bytes || bytes.length !== 32) return false;
    let y = 0n;
    for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(bytes[i]);
    y &= (1n << 255n) - 1n; // drop the sign bit
    if (y >= P) return false;
    const y2 = (y * y) % P;
    const u = (y2 - 1n + P) % P;
    const v = (D * y2 + 1n) % P;
    if (v === 0n) return false;
    const xx = (u * modInv(v)) % P;
    if (xx === 0n) return true;
    return modPow(xx, (P - 1n) / 2n) === 1n; // Legendre symbol: 1 means a square root exists
  }

  const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));

  // seeds: array of Uint8Array (without bump). programId: 32-byte Uint8Array.
  // Returns { address, bump, tries } or throws with a plain-language message.
  async function derive(seeds, programId) {
    if (!programId || programId.length !== 32) throw new Error("The program ID must be a 32-byte Solana address.");
    if (seeds.length > MAX_SEEDS - 1) throw new Error(`At most ${MAX_SEEDS - 1} seeds (the bump is the 16th).`);
    for (const s of seeds) if (s.length > MAX_SEED_LEN) throw new Error(`Each seed is at most ${MAX_SEED_LEN} bytes; one of yours is ${s.length}.`);
    const head = seeds.reduce((n, s) => n + s.length, 0);
    for (let bump = 255; bump >= 0; bump--) {
      const buf = new Uint8Array(head + 1 + 32 + MARKER.length);
      let o = 0;
      for (const s of seeds) { buf.set(s, o); o += s.length; }
      buf[o++] = bump;
      buf.set(programId, o); o += 32;
      buf.set(MARKER, o);
      const hash = await sha256(buf);
      if (!isOnCurve(hash)) return { address: b58encode(hash), bump, tries: 256 - bump };
    }
    throw new Error("No bump worked for those seeds. Change a seed and try again.");
  }

  // One seed line from the page: "text:…", "addr:…", "hex:…" or plain text.
  function parseSeed(line) {
    const t = String(line ?? "").trim();
    if (!t) return null;
    const m = t.match(/^(text|addr|hex):(.*)$/s);
    const kind = m ? m[1] : "text", body = m ? m[2] : t;
    if (kind === "text") return new TextEncoder().encode(body);
    if (kind === "addr") {
      if (!isAddress(body.trim())) throw new Error(`"${body.trim()}" is not a Solana address.`);
      return b58decode(body.trim());
    }
    const h = body.trim().replace(/^0x/, "");
    if (!/^[0-9a-fA-F]*$/.test(h) || h.length % 2) throw new Error(`"${body.trim()}" is not hex (whole bytes, like deadbeef).`);
    return Uint8Array.from(h.match(/../g) || [], (x) => parseInt(x, 16));
  }

  const api = { b58encode, b58decode, isAddress, isOnCurve, derive, parseSeed, MAX_SEEDS, MAX_SEED_LEN };
  if (typeof window !== "undefined") window.BP = api;
  if (typeof module !== "undefined") module.exports = api;
})();
