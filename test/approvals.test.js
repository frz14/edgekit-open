// Token approvals: which accounts count, what gets built, and the route end to end against a stubbed RPC.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Keypair, PublicKey, SystemProgram, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, AccountLayout, MintLayout, createRevokeInstruction, createTransferInstruction } from "@solana/spl-token";
import { approvalState, onlyRevokes, onlyWalletSigns, tools } from "../src/tools.js";
import { body, limited, refuseBlocked, json } from "../src/http.js";

const key = () => Keypair.generate().publicKey;
const wallet = key();

test("approvalState: only the wallet's own live approvals", () => {
  const base = { owner: wallet, delegate: key(), delegatedAmount: 5n, isFrozen: false };
  assert.equal(approvalState(base, wallet), "active");
  assert.equal(approvalState({ ...base, isFrozen: true }, wallet), "frozen");
  assert.equal(approvalState({ ...base, delegate: null }, wallet), null);
  assert.equal(approvalState({ ...base, delegatedAmount: 0n }, wallet), null);
  assert.equal(approvalState({ ...base, owner: key() }, wallet), null);
});

function account({ delegate = null, state = 1, program = TOKEN_PROGRAM_ID }) {
  const data = Buffer.alloc(AccountLayout.span);
  AccountLayout.encode({
    mint: key(), owner: wallet, amount: 10n, delegateOption: delegate ? 1 : 0, delegate: delegate || PublicKey.default, state,
    isNativeOption: 0, isNative: 0n, delegatedAmount: delegate ? 7n : 0n, closeAuthorityOption: 0, closeAuthority: PublicKey.default,
  }, data);
  return { pubkey: key().toBase58(), account: { data: [data.toString("base64"), "base64"], owner: program.toBase58(), lamports: 2039280, executable: false } };
}

test("POST /api/tools/approvals: lists approvals and builds revoke-only txs signed by the wallet alone", async (t) => {
  const accounts = [...Array.from({ length: 60 }, () => account({ delegate: key() })), account({}), account({ delegate: key(), state: 2 })];
  const accounts2022 = [account({ delegate: key(), program: TOKEN_2022_PROGRAM_ID })];
  const real = globalThis.fetch;
  t.after(() => (globalThis.fetch = real));
  globalThis.fetch = async (_url, init) => {
    const { method, params } = JSON.parse(init.body);
    const mint = Buffer.alloc(MintLayout.span);
    MintLayout.encode({ mintAuthorityOption: 0, mintAuthority: PublicKey.default, supply: 1000n, decimals: 6, isInitialized: true, freezeAuthorityOption: 0, freezeAuthority: PublicKey.default }, mint);
    const result = method === "getMultipleAccounts"
      ? { value: params[0].map(() => ({ data: [mint.toString("base64"), "base64"], owner: TOKEN_PROGRAM_ID.toBase58(), lamports: 1, executable: false })) }
      : method === "getTokenAccountsByOwner"
      ? { value: params[1].programId === TOKEN_PROGRAM_ID.toBase58() ? accounts : accounts2022 }
      : { value: { blockhash: "4vJ9JU1bJJE96FWSJKvHsmmFADCg4gpZQff4P3bkLKi" } };
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
  };
  const url = new URL("https://edgekit.test/api/tools/approvals");
  const req = new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: wallet.toBase58() }) });
  const out = await (await tools(req, { SOLANA_RPC_URL: "http://rpc.test" }, url, { body, limited, refuseBlocked, json })).json();
  assert.equal(out.summary.count, 61);
  assert.equal(out.summary.frozen, 1);
  assert.equal(out.summary.approvals.length, 62);
  assert.equal(out.summary.approvals[0].decimals, 6);
  assert.equal(out.summary.approvals.at(-1).state, "frozen");
  assert.ok(out.txs.length > 1, "split into several txs");
  const programs = [];
  for (const b of out.txs) {
    assert.ok(onlyWalletSigns(b, wallet.toBase58()));
    assert.ok(onlyRevokes(b, wallet.toBase58()));
    const m = VersionedTransaction.deserialize(Buffer.from(b, "base64")).message;
    for (const ix of m.compiledInstructions) {
      const program = m.staticAccountKeys[ix.programIdIndex].toBase58();
      if (program === "ComputeBudget111111111111111111111111111111") continue;
      assert.deepEqual([...ix.data], [5], "Revoke, nothing else");
      programs.push(program);
    }
  }
  assert.equal(programs.filter((p) => p === TOKEN_PROGRAM_ID.toBase58()).length, 60);
  assert.equal(programs.filter((p) => p === TOKEN_2022_PROGRAM_ID.toBase58()).length, 1);
  assert.equal(programs.length, 61);
});

test("onlyRevokes: refuses a transfer hidden next to a revoke", () => {
  const build = (...instructions) => Buffer.from(new VersionedTransaction(new TransactionMessage({
    payerKey: wallet, recentBlockhash: "4vJ9JU1bJJE96FWSJKvHsmmFADCg4gpZQff4P3bkLKi", instructions,
  }).compileToV0Message()).serialize()).toString("base64");
  const revoke = createRevokeInstruction(key(), wallet);
  assert.ok(onlyRevokes(build(revoke), wallet.toBase58()));
  assert.ok(!onlyRevokes(build(revoke, SystemProgram.transfer({ fromPubkey: wallet, toPubkey: key(), lamports: 1 })), wallet.toBase58()));
  assert.ok(!onlyRevokes(build(revoke, createTransferInstruction(key(), key(), wallet, 1n)), wallet.toBase58()));
  assert.ok(!onlyRevokes("not a transaction", wallet.toBase58()));
});
