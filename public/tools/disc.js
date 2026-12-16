// Anchor discriminator: the 8-byte prefix Anchor puts on instruction, account and event data,
// worked out in the browser. The maths lives in /lib/disc.js (window.BD) so test/disc.test.js
// can check it against known Anchor values.
(() => {
  const { $, esc, icon, alive, copyBtn } = B;
  const BD = window.BD;

  if (!document.getElementById("dc-css")) document.head.insertAdjacentHTML("beforeend", `<style id="dc-css">
    .dc-out .kv .num{min-width:0;text-align:right;overflow-wrap:anywhere}
    .dc-mono{font:13px/1.6 var(--mono);word-break:break-all}
    .dc-presets{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
  </style>`);

  B.tool({
    id: "anchor-discriminator", group: "Dev", title: "Anchor discriminator", desc: "The 8-byte prefix for an Anchor instruction, account or event", icon: "hash", order: 67,
    render(root) {
      root.innerHTML = `<div class="tool-narrow"><h1 class="page-h">Anchor discriminator</h1>
        <p class="page-sub">Anchor prefixes instruction, account and event data with 8 bytes: the start of sha256 of <span class="mono">global:&lt;instruction&gt;</span>, <span class="mono">account:&lt;Account&gt;</span> or <span class="mono">event:&lt;Event&gt;</span>. Type the name from the Rust code and get the bytes, ready to paste. Runs in your browser; nothing is uploaded.</p>
        <div class="card">
          <div class="dc-presets">
            <button type="button" class="chip" data-kind="instruction" data-name="initialize">initialize</button>
            <button type="button" class="chip" data-kind="instruction" data-name="buy">buy</button>
            <button type="button" class="chip" data-kind="account" data-name="Vault">account Vault</button>
            <button type="button" class="chip" data-kind="event" data-name="TradeEvent">event TradeEvent</button>
          </div>
          <div class="seg" data-seg="kind">
            <button type="button" data-v="instruction" class="on">Instruction</button>
            <button type="button" data-v="account">Account</button>
            <button type="button" data-v="event">Event</button>
          </div>
          <div class="field" style="margin-top:14px"><label for="dc-name">Name</label>
            <input class="input mono" id="dc-name" autocomplete="off" spellcheck="false" placeholder="buy_exact_in">
            <p class="note" style="margin:6px 0 0">Instruction names hash in snake_case, so <span class="mono">buyExactIn</span> works too. Account and event names hash exactly as written, PascalCase.</p></div>
          <div class="sep"></div><div id="dc-out" class="dc-out"></div>
        </div></div>`;
      const el = root, out = $("#dc-out", el);
      let kind = "instruction", seq = 0;
      const warn = (t) => `<div class="notice warn">${icon("circle-alert")}<div>${esc(t)}</div></div>`;
      const row = (k, v) => `<div class="kv"><span>${esc(k)}</span><span class="num dc-mono">${esc(v)} ${copyBtn(v, "Copy")}</span></div>`;
      const calc = async () => {
        const mine = ++seq;
        const name = $("#dc-name", el).value;
        if (!name.trim()) { out.innerHTML = `<div class="empty">The discriminator appears here.</div>`; return; }
        try {
          const r = await BD.discriminator(kind, name);
          if (!alive(root) || mine !== seq) return;
          out.innerHTML = `
            ${row("Hashed text", r.preimage)}
            ${row("Hex", r.hex)}
            ${row("Bytes", r.rust)}
            ${row("TypeScript", r.ts)}
            <p class="note" style="margin:10px 0 0">These 8 bytes go first in the data; the arguments follow, Borsh-encoded. Programs that set a custom discriminator in Anchor (0.30+) won't match this.</p>`;
        } catch (e) { if (alive(root) && mine === seq) out.innerHTML = warn(e.message); }
      };
      el.querySelectorAll("[data-seg] button").forEach((b) => (b.onclick = () => {
        kind = b.dataset.v;
        el.querySelectorAll("[data-seg] button").forEach((x) => x.classList.toggle("on", x === b));
        calc();
      }));
      el.querySelectorAll(".dc-presets .chip").forEach((c) => (c.onclick = () => {
        $("#dc-name", el).value = c.dataset.name;
        el.querySelector(`[data-seg] button[data-v="${c.dataset.kind}"]`).click();
        $("#dc-name", el).focus();
      }));
      el.oninput = calc; calc();
    },
  });
})();
