// Anchor discriminator: checked against sha256 computed independently with node:crypto and
// against the well-known Anchor value for global:initialize.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import vm from "node:vm";

const ctx = { module: { exports: {} }, crypto: globalThis.crypto, TextEncoder };
vm.runInNewContext(readFileSync(new URL("../public/lib/disc.js", import.meta.url), "utf8"), ctx);
const BD = ctx.module.exports;

const want = (pre) => [...createHash("sha256").update(pre).digest().subarray(0, 8)];

test("instruction: global:initialize matches the known Anchor discriminator", async () => {
  const r = await BD.discriminator("instruction", "initialize");
  assert.equal(r.preimage, "global:initialize");
  assert.deepEqual([...r.bytes], [175, 175, 109, 31, 13, 152, 155, 237]);
  assert.equal(r.hex, "afaf6d1f0d989bed");
});

test("instruction names hash in snake_case however they are typed", async () => {
  for (const name of ["buy_exact_in", "buyExactIn", "BuyExactIn", "buy exact in"]) {
    const r = await BD.discriminator("instruction", name);
    assert.equal(r.preimage, "global:buy_exact_in", name);
    assert.deepEqual([...r.bytes], want("global:buy_exact_in"), name);
  }
  assert.equal(BD.snake("buyNFT"), "buy_nft");
  assert.equal(BD.snake("parseURLData"), "parse_url_data");
});

test("account and event names hash as written, PascalCase", async () => {
  const a = await BD.discriminator("account", "Vault");
  assert.equal(a.preimage, "account:Vault");
  assert.deepEqual([...a.bytes], want("account:Vault"));
  const e = await BD.discriminator("event", "TradeEvent");
  assert.equal(e.preimage, "event:TradeEvent");
  assert.deepEqual([...e.bytes], want("event:TradeEvent"));
  // Case matters: a lowercased account name is a different discriminator.
  assert.notDeepEqual((await BD.discriminator("account", "vault")).bytes, a.bytes);
});

test("formats are paste-ready", async () => {
  const r = await BD.discriminator("instruction", "buy");
  assert.deepEqual([...r.bytes], want("global:buy"));
  assert.equal(r.rust, `[${r.bytes.join(", ")}]`);
  assert.equal(r.ts, `Buffer.from([${r.bytes.join(", ")}])`);
  assert.match(r.hex, /^[0-9a-f]{16}$/);
});

test("bad input is named, not hashed", async () => {
  await assert.rejects(() => BD.discriminator("instruction", "  "), /Type a name/);
  await assert.rejects(() => BD.discriminator("instruction", "buy()"), /letters, digits/);
  await assert.rejects(() => BD.discriminator("nope", "buy"), /instruction, account or event/);
});
