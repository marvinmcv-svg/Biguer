/* Public RPCs (place_order, track_order) with the publishable key. 6 s timeout. */
"use strict";
const CFG = require("../js/config.js");
function make(env = process.env) {
  const url = env.SUPABASE_URL || CFG.supabaseUrl, key = env.SUPABASE_PUBLISHABLE_KEY || CFG.supabaseKey;
  if (!url || !key) return null;
  async function rpc(fn, body) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: "POST", signal: ctl.signal, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const m = String(j.message || "unknown"); return { error: m.split(":")[0] === "sold_out" ? m : m.replace(/^.*?(\w+(:.+)?)$/, "$1") }; }
      return j;
    } finally { clearTimeout(t); }
  }
  return { placeOrder: (payload) => rpc("place_order", { payload }), trackOrder: (token) => rpc("track_order", { token }) };
}
module.exports = { make };
