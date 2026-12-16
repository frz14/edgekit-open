// Shared by the Anchor discriminator page and test/disc.test.js.
// Anchor prefixes instruction data, account data and event data with an 8-byte discriminator:
// the first 8 bytes of sha256("<namespace>:<name>"), where the namespace is "global" for
// instructions (name in snake_case), "account" for accounts and "event" for events
// (name in PascalCase, as written in the Rust code). Everything runs locally.
(() => {
  const NAMESPACES = { instruction: "global", account: "account", event: "event" };

  // Anchor converts the Rust fn name to snake_case for the preimage, so "buyExactIn",
  // "buy_exact_in" and "BuyExactIn" all hash the same. Acronym runs stay together:
  // "buyNFT" -> "buy_nft", "parseURLData" -> "parse_url_data".
  function snake(name) {
    return String(name)
      .trim()
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
      .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
      .replace(/[\s-]+/g, "_")
      .toLowerCase();
  }

  // Account and event names hash exactly as written (PascalCase); only trim whitespace.
  function preimage(kind, name) {
    const ns = NAMESPACES[kind];
    if (!ns) throw new Error("Pick instruction, account or event.");
    const clean = String(name ?? "").trim();
    if (!clean) throw new Error("Type a name first.");
    if (!/^[A-Za-z_][A-Za-z0-9_ -]*$/.test(clean)) throw new Error("Names are letters, digits and underscores.");
    return `${ns}:${kind === "instruction" ? snake(clean) : clean.replace(/[\s-]+/g, "")}`;
  }

  async function discriminator(kind, name) {
    const pre = preimage(kind, name);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pre)));
    const bytes = [...hash.subarray(0, 8)];
    return {
      preimage: pre,
      bytes,
      hex: bytes.map((b) => b.toString(16).padStart(2, "0")).join(""),
      rust: `[${bytes.join(", ")}]`,
      ts: `Buffer.from([${bytes.join(", ")}])`,
    };
  }

  const api = { snake, preimage, discriminator };
  if (typeof window !== "undefined") window.BD = api;
  if (typeof module !== "undefined") module.exports = api;
})();
