// PDA inspector: derive a program-derived address from seeds + program ID, entirely in the browser.
// The maths lives in /lib/pda.js (window.BP) so test/pda.test.js can check it against @solana/web3.js.
(() => {
  const { $, esc, icon, alive, copyBtn } = B;
  const BP = window.BP;
  const ATA_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
  const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

  if (!document.getElementById("pd-css")) document.head.insertAdjacentHTML("beforeend", `<style id="pd-css">
    .pd-addr{font:13px/1.6 var(--mono);word-break:break-all}
    .pd-out .kv .num{min-width:0;text-align:right}
    .pd-presets{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
  </style>`);

  B.tool({
    id: "pda", group: "Dev", title: "PDA inspector", desc: "Derive a program-derived address from seeds", icon: "fingerprint", order: 66,
    render(root) {
      root.innerHTML = `<div class="tool-narrow"><h1 class="page-h">PDA inspector</h1>
        <p class="page-sub">A program-derived address (PDA) is worked out from seeds and a program ID, with a bump byte chosen so no private key exists for it. Paste the seeds a program uses and get the address and bump. Runs in your browser; nothing is uploaded.</p>
        <div class="card">
          <div class="pd-presets">
            <button type="button" class="chip" id="pd-ata">Associated token account</button>
            <button type="button" class="chip" id="pd-meta">Metaplex metadata</button>
          </div>
          <div class="field"><label for="pd-prog">Program ID</label>
            <input class="input mono" id="pd-prog" autocomplete="off" spellcheck="false" placeholder="ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"></div>
          <div class="field"><label for="pd-seeds">Seeds, one per line</label>
            <textarea class="input mono" id="pd-seeds" spellcheck="false" style="min-height:96px" placeholder="metadata&#10;addr:metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s&#10;addr:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"></textarea>
            <p class="note" style="margin:6px 0 0">Plain lines are text. Prefix with <span class="mono">addr:</span> for an address seed or <span class="mono">hex:</span> for raw bytes. At most 15 seeds, 32 bytes each; the bump is added for you.</p></div>
          <div class="sep"></div><div id="pd-out" class="pd-out"></div>
        </div></div>`;
      const el = root, out = $("#pd-out", el);
      const warn = (t) => `<div class="notice warn">${icon("circle-alert")}<div>${esc(t)}</div></div>`;
      const hint = (t) => `<div class="empty">${esc(t)}</div>`;
      let seq = 0;
      const calc = async () => {
        const mine = ++seq;
        const prog = $("#pd-prog", el).value.trim();
        const lines = $("#pd-seeds", el).value.split("\n").filter((l) => l.trim());
        if (!prog && !lines.length) { out.innerHTML = hint("The derived address and bump appear here."); return; }
        if (!BP.isAddress(prog)) { out.innerHTML = warn("That program ID isn't a Solana address."); return; }
        let seeds;
        try { seeds = lines.map((l) => BP.parseSeed(l)); } catch (e) { out.innerHTML = warn(e.message); return; }
        try {
          const r = await BP.derive(seeds, BP.b58decode(prog));
          if (!alive(root) || mine !== seq) return;
          out.innerHTML = `<div class="label">Program-derived address</div>
            <p class="pd-addr">${esc(r.address)} ${copyBtn(r.address, "Copy")}</p>
            <div class="kv"><span>Bump</span><span class="num">${r.bump}</span></div>
            <div class="kv"><span>Seeds</span><span class="num">${seeds.length} (+ bump)</span></div>
            <p class="note" style="margin:10px 0 0">Bumps ${r.tries === 1 ? "255 worked first try" : `256 down to ${r.bump + 1} landed on the curve, so ${r.bump} is the first that works`}. This address has no private key; only the program can sign for it.</p>`;
        } catch (e) { if (alive(root) && mine === seq) out.innerHTML = warn(e.message); }
      };
      const preset = (prog, seeds) => { $("#pd-prog", el).value = prog; $("#pd-seeds", el).value = seeds; calc(); $("#pd-seeds", el).focus(); };
      $("#pd-ata", el).onclick = () => preset(ATA_PROGRAM, `addr:<wallet>\naddr:${TOKEN_PROGRAM}\naddr:<mint>`);
      $("#pd-meta", el).onclick = () => preset("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s",
        "metadata\naddr:metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s\naddr:<mint>");
      el.oninput = calc; calc();
    },
  });
})();
