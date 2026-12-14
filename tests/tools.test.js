/* Golden tests for BigIA's deterministic tools. Fixed clocks (America/La_Paz = UTC-4):
 *   FRI_20  = Friday 2026-12-11 20:00  (both branches open until 22:45)
 *   MON_20  = Monday 2026-12-14 20:00  (closed on Mondays)
 *   FRI_2240 = Friday 22:40 (5 minutes before closing) */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../api/_tools.js");
const B = require("../js/data.js");

const FRI_20 = new Date("2026-12-12T00:00:00Z");
const MON_20 = new Date("2026-12-15T00:00:00Z");
const FRI_2240 = new Date("2026-12-12T02:40:00Z");
const quiet = () => {};

function sess(state, now = FRI_20, extra = {}) {
  const events = [];
  const s = T.createSession(state || {}, Object.assign({ now, log: quiet, onEvent: (e) => events.push(e) }, extra));
  s.out = events;
  return s;
}
async function readyToConfirm(s) {
  await T.runTool("cart_add", { items: [{ item: "cheese bacon", size: "doble", qty: 2 }, { item: "papas", qty: 1 }] }, s);
  await T.runTool("set_order_details", { service: "pickup", branch: "Santos Dumont", when: "asap", name: "Ana", phone: "71234567" }, s);
  return T.runTool("prepare_order", {}, s);
}

test("catalog prices come straight from the menu PDF data", () => {
  assert.equal(T.CAT["cheese-bacon-s"].price, 42);
  assert.equal(T.CAT["cheese-bacon-d"].price, 52);
  assert.equal(T.CAT["premium-s"].price, 39);
  assert.equal(T.CAT["cheese-bacon-s-combo"].price, 62);
  assert.equal(T.CAT["papas"].price, 12);
  assert.equal(T.CAT["x-carne"].price, 15);
  assert.equal(T.CAT["clasica-kids-d"], undefined, "Kids only comes simple");
});

test("search finds items by synonyms and handles 'sin X'", () => {
  const r = T.search("una con piña");
  assert.ok(r.results.some((x) => /Piña/.test(x.name)));
  const crispy = T.search("la crispi");
  assert.ok(crispy.results.some((x) => /Crispy/.test(x.name)));
  const veg = T.search("tenés algo vegetariano?");
  assert.ok(veg.note, "vegetarian questions get an honest note");
  assert.equal(T.search("sin tocino").results.some((x) => /Cheese Bacon/.test(x.name)), false);
});

test("resolve asks when the size is ambiguous, never guesses", () => {
  const r = T.resolve("tommy");
  assert.ok(r.options || (r.item && r.item.id.startsWith("tommy")));
  const d = T.resolve("tommy", "doble");
  assert.equal(d.item.id, "tommy-d");
  const kidsDouble = T.resolve("clasica kids", "doble");
  assert.ok(kidsDouble.error || kidsDouble.note || (kidsDouble.item && kidsDouble.item.id === "clasica-kids-s"));
});

test("cart_add prices the cart deterministically (the model never does money)", async () => {
  const s = sess();
  const r = await T.runTool("cart_add", { items: [{ item: "cheese bacon", size: "doble", qty: 2 }, { item: "coca cola", qty: 1 }] }, s);
  assert.equal(r.cart.total, 52 * 2 + 12);
  assert.ok(s.out.some((e) => e.type === "cart"));
});

test("quantities are clamped", async () => {
  const s = sess();
  const r = await T.runTool("cart_add", { items: [{ item: "suiza", size: "simple", qty: 9999 }] }, s);
  assert.ok(r.cart.lines[0].qty <= 50);
  assert.ok(r.cart.lines[0].qty >= 1);
});

test("combo hint appears when burger + papas + drink are bought separately", async () => {
  const s = sess();
  await T.runTool("cart_add", { items: [{ item: "crispy", size: "simple" }, { item: "papas" }, { item: "sprite" }] }, s);
  const hints = T.comboHints(s.state.cart);
  assert.equal(hints[0].type, "switch_to_combo");
  const swap = await T.runTool("cart_swap_to_combo", { item: "crispy" }, s);
  assert.equal(swap.total_before, 42 + 12 + 12);
  assert.equal(swap.total_after, 62);
});

test("upsell is offered at most once per conversation", async () => {
  const s = sess();
  await T.runTool("cart_add", { items: [{ item: "premium", size: "simple" }] }, s);
  const a = await T.runTool("suggest_upsell", {}, s);
  assert.ok(a.suggestion);
  const b = await T.runTool("suggest_upsell", {}, s);
  assert.equal(b.suggestion, null);
});

test("delivery: needs an address or location, readback and WhatsApp mention the fee is quoted", async () => {
  assert.equal(B.config.delivery, true);
  const s = sess();
  await T.runTool("cart_add", { items: [{ item: "cheese-bacon-s", qty: 1 }] }, s);
  const r = await T.runTool("set_order_details", { service: "delivery", branch: "santos-dumont", when: "asap", name: "Ana", phone: "71234567" }, s);
  assert.equal(s.state.order.service, "delivery");
  assert.deepEqual(r.missing, ["address"]);
  const loc = await T.runTool("request_location", {}, s);
  assert.equal(loc.shown, true);
  await T.runTool("set_order_details", { address: "Av. Beni 3er anillo", reference: "portón negro" }, s);
  const p = await T.runTool("prepare_order", {}, s);
  assert.ok(p.summary, JSON.stringify(p));
  assert.match(p.summary, /Delivery desde \*\*Santos Dumont\*\* a Av\. Beni/);
  assert.match(p.summary, /envío \(se confirma por WhatsApp\)/);
  assert.doesNotMatch(p.summary, /Bs \d+ de envío/);
});

test("phone validation: Bolivian mobile, 8 digits starting with 6 or 7", async () => {
  const s = sess();
  assert.ok((await T.runTool("set_order_details", { phone: "1234" }, s)).errors.length);
  assert.equal((await T.runTool("set_order_details", { phone: "+591 7123 4567" }, s)).errors.length, 0);
  assert.equal(s.state.order.phone, "71234567");
});

test("hours: closed on Monday, time slot outside hours rejected", async () => {
  const mon = sess({}, MON_20);
  const r = await T.runTool("set_order_details", { branch: "Santos Dumont", when: "asap" }, mon);
  assert.ok(r.errors.some((e) => /cerrad/i.test(e)));
  const fri = sess();
  const late = await T.runTool("set_order_details", { branch: "San Aurelio", when: "23:30" }, fri);
  assert.ok(late.errors.length);
  const ok = await T.runTool("set_order_details", { branch: "San Aurelio", when: "21:00" }, fri);
  assert.equal(ok.errors.length, 0);
});

test("branch status uses La Paz time", () => {
  const sd = B.branches.find((b) => b.id === "santos-dumont");
  assert.equal(B.branchStatus(sd, FRI_20).open, true);
  assert.equal(B.branchStatus(sd, MON_20).open, false);
  assert.equal(B.branchStatus(sd, FRI_2240).closingSoon, true);
});

test("prepare_order emits a readback and a token; nothing is placed yet", async () => {
  const s = sess();
  const r = await readyToConfirm(s);
  assert.ok(r.token && /^[0-9a-f]{16}$/.test(r.token));
  assert.equal(r.total, 52 * 2 + 12);
  assert.equal(s.state.stage, "awaiting_confirmation");
  assert.ok(s.out.some((e) => e.type === "readback"));
  assert.ok(!s.out.some((e) => e.type === "order"));
});

test("place_order refuses a stale token after the cart changes", async () => {
  const s = sess();
  const { token } = await readyToConfirm(s);
  await T.runTool("cart_add", { items: [{ item: "fanta" }] }, s);
  const r = await T.runTool("place_order", { token }, s);
  assert.ok(r.error);
  assert.ok(!s.out.some((e) => e.type === "order"));
});

test("place_order refuses after order details change", async () => {
  const s = sess();
  const { token } = await readyToConfirm(s);
  await T.runTool("set_order_details", { branch: "San Aurelio" }, s);
  assert.equal(s.state.stage, "browsing");
  assert.ok((await T.runTool("place_order", { token }, s)).error);
});

test("place_order without backend builds a WhatsApp link to the chosen branch and is idempotent", async () => {
  const s = sess();
  const { token } = await readyToConfirm(s);
  const r = await T.runTool("place_order", { token }, s);
  assert.equal(r.placed, true);
  const ev = s.out.find((e) => e.type === "order");
  assert.match(ev.url, /^https:\/\/wa\.me\/59175345585\?text=/);
  assert.match(decodeURIComponent(ev.url), /Total: Bs 116/);
  const again = await T.runTool("place_order", { token }, s);
  assert.equal(again.already_placed, true);
  assert.equal(again.id, r.id);
  assert.equal(s.state.history.length, 1);
});

test("place_order uses the DB total and tracking token when a backend is configured", async () => {
  let payload = null;
  const backend = { placeOrder: async (p) => { payload = p; return { ok: true, code: "BG-1042", total: 116, tracking_token: "0b6f3c1e-8e2a-4c55-9a51-3a8a4c2b9d10" }; }, trackOrder: async () => null };
  const s = sess({}, FRI_20, { backend, siteUrl: "https://biguer.vercel.app" });
  const { token } = await readyToConfirm(s);
  const r = await T.runTool("place_order", { token }, s);
  assert.equal(r.id, "BG-1042");
  assert.equal(payload.channel, "bigia");
  assert.deepEqual(payload.items.map((x) => x.id).sort(), ["cheese-bacon-d", "papas"]);
  assert.ok(!("price" in payload.items[0]), "prices never leave the client; the DB re-prices");
  const ev = s.out.find((e) => e.type === "order");
  assert.equal(ev.track, "https://biguer.vercel.app/seguimiento/?t=0b6f3c1e-8e2a-4c55-9a51-3a8a4c2b9d10");
});

test("business errors from the DB revert to browsing", async () => {
  const backend = { placeOrder: async () => ({ error: "sold_out:Crispy Doble" }), trackOrder: async () => null };
  const s = sess({}, FRI_20, { backend });
  const { token } = await readyToConfirm(s);
  const r = await T.runTool("place_order", { token }, s);
  assert.match(r.error, /agotó/);
  assert.equal(s.state.stage, "browsing");
});

test("isYes only accepts short, unambiguous confirmations", () => {
  for (const y of ["sí", "Si", "dale", "Listo!", "confirmo", "sí, mandalo", "ok"]) assert.equal(T.isYes(y), true, y);
  for (const n of ["no", "sí pero sin cebolla", "dale, agregá una coca", "esperá", "", "si ".repeat(40)]) assert.equal(T.isYes(n), false, n);
});

test("sanitizeState drops tampered client state", () => {
  const st = T.sanitizeState({ cart: { "cheese-bacon-s": 3, "fake-item": 2, papas: -4 }, stage: "placed", order: { phone: "abc", branch: "nowhere" }, history: new Array(10).fill({ id: "x", cart: {} }) });
  assert.deepEqual(Object.keys(st.cart), ["cheese-bacon-s"]);
  assert.ok(!st.order.phone);
  assert.ok(!st.order.branch);
  assert.ok(st.history.length <= 3);
});

test("tool schemas are strict and well-formed", () => {
  const names = new Set();
  for (const t of T.TOOLS) {
    assert.ok(!names.has(t.name)); names.add(t.name);
    assert.equal(t.input_schema.type, "object");
    assert.equal(t.input_schema.additionalProperties, false);
    assert.ok(t.description.length > 10);
  }
});

test("bigia handler: 405 on GET and 503 when no API key is configured", async () => {
  const handler = require("../api/bigia.js");
  const mk = (method) => { const res = { headers: {}, body: "", setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b || ""; } }; return [{ method, headers: {}, body: { messages: [{ role: "user", content: "hola" }] } }, res]; };
  const [rq1, rs1] = mk("GET"); await handler(rq1, rs1); assert.equal(rs1.statusCode, 405);
  const saved = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY;
  const [rq2, rs2] = mk("POST"); await handler(rq2, rs2); assert.equal(rs2.statusCode, 503);
  if (saved) process.env.ANTHROPIC_API_KEY = saved;
});

test("message history is trimmed and starts with the user", () => {
  const { toApiMessages } = require("../api/bigia.js");
  const out = toApiMessages([{ role: "assistant", content: "hola" }, { role: "system", content: "x" }, { role: "user", content: "a".repeat(5000) }, { role: "user", content: "b" }]);
  assert.equal(out[0].role, "user");
  assert.equal(out.length, 1);
  assert.ok(out[0].content.length <= 1200 + 2);
});
