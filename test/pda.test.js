// PDA inspector: derivation checked against @solana/web3.js findProgramAddressSync / isOnCurve.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import vm from "node:vm";
import { PublicKey } from "@solana/web3.js";

const ctx = { module: { exports: {} }, crypto: globalThis.crypto, TextEncoder };
vm.runInNewContext(readFileSync(new URL("../public/lib/pda.js", import.meta.url), "utf8"), ctx);
const BP = ctx.module.exports;

const ATA = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const TOKEN = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const META = new PublicKey("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
const WALLET = new PublicKey("FMhUv4VukPN7gJHatig7N8LfosFYgAWHV7FeTHDLnj5b");
const USDC = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

test("derive: associated token account matches web3.js", async () => {
  const [want, bump] = PublicKey.findProgramAddressSync([WALLET.toBuffer(), TOKEN.toBuffer(), USDC.toBuffer()], ATA);
  const got = await BP.derive([WALLET.toBuffer(), TOKEN.toBuffer(), USDC.toBuffer()], ATA.toBuffer());
  assert.equal(got.address, want.toBase58());
  assert.equal(got.bump, bump);
});

test("derive: Metaplex metadata PDA from parsed seed lines matches web3.js", async () => {
  const [want, bump] = PublicKey.findProgramAddressSync([Buffer.from("metadata"), META.toBuffer(), USDC.toBuffer()], META);
  const got = await BP.derive(
    [BP.parseSeed("metadata"), BP.parseSeed(`addr:${META.toBase58()}`), BP.parseSeed(`addr:${USDC.toBase58()}`)],
    BP.b58decode(META.toBase58()));
  assert.equal(got.address, want.toBase58());
  assert.equal(got.bump, bump);
});

test("derive: random seeds and programs match web3.js, bump included", async () => {
  for (let i = 0; i < 25; i++) {
    const prog = new PublicKey(randomBytes(32));
    const seeds = [randomBytes(8), Buffer.from(`seed-${i}`)];
    const [want, bump] = PublicKey.findProgramAddressSync(seeds, prog);
    const got = await BP.derive(seeds.map((s) => Uint8Array.from(s)), prog.toBuffer());
    assert.equal(got.address, want.toBase58(), `case ${i}`);
    assert.equal(got.bump, bump, `case ${i} bump`);
    assert.equal(BP.isOnCurve(BP.b58decode(got.address)), false, "a PDA is off the curve");
  }
});

test("isOnCurve agrees with web3.js on random bytes", () => {
  for (let i = 0; i < 200; i++) {
    const b = randomBytes(32);
    assert.equal(BP.isOnCurve(b), PublicKey.isOnCurve(b));
  }
});

test("parseSeed: text, addr, hex, and refusals", () => {
  assert.deepEqual([...BP.parseSeed("metadata")], [...Buffer.from("metadata")]);
  assert.deepEqual([...BP.parseSeed("text:addr:not-a-prefix")], [...Buffer.from("addr:not-a-prefix")]);
  assert.deepEqual([...BP.parseSeed("hex:deadBEEF")], [0xde, 0xad, 0xbe, 0xef]);
  assert.equal(BP.parseSeed("  "), null);
  assert.throws(() => BP.parseSeed("addr:not-an-address"), /not a Solana address/);
  assert.throws(() => BP.parseSeed("hex:abc"), /not hex/);
});

test("derive refuses oversized seeds and bad program IDs", async () => {
  await assert.rejects(BP.derive([new Uint8Array(33)], ATA.toBuffer()), /at most 32 bytes/);
  await assert.rejects(BP.derive(Array.from({ length: 16 }, () => new Uint8Array(1)), ATA.toBuffer()), /At most 15 seeds/);
  await assert.rejects(BP.derive([], new Uint8Array(31)), /32-byte/);
});
