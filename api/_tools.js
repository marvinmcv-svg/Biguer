/* BigIA deterministic tools. The model proposes; this file validates and executes.
 * Every price, total, deal, opening hour and order is computed here from js/data.js. */
"use strict";
const crypto = require("crypto");
const B = require("../js/data.js");
const CAT = B.catalog();
const MAX_LINES = 30, MAX_QTY = 50;
const money = (n) => `Bs ${Math.round(n * 100) / 100}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLERGEN = "No tenemos información de alérgenos publicada: consultala directamente con la sucursal antes de pedir.";

/* ---------------- text helpers ---------------- */
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
// local, English and slang → menu words (whole-word). Multi-word keys first.
const SYNONYMS = {
  "coca cola": "coca", "coke": "coca", "cocacola": "coca", "gaseosa": "bebida", "gaseosas": "bebida", "refresco": "bebida", "soda": "bebida", "sodas": "bebida", "drink": "bebida", "bebidas": "bebida",
  "papitas": "papas", "fries": "papas", "francesa": "papas", "papa": "papas",
  "bacon": "tocino", "panceta": "tocino", "beicon": "tocino",
  "hongos": "champinones", "champinon": "champinones", "mushroom": "champinones", "mushrooms": "champinones",
  "anana": "pina", "pineapple": "pina", "pinia": "pina",
  "nino": "kids", "ninos": "kids", "chico": "kids", "infantil": "kids", "pequena": "kids", "peque": "kids", "nene": "kids",
  "double": "doble", "dobles": "doble", "single": "simple",
  "hamburguesa": "biguer", "hamburguesas": "biguer", "burger": "biguer", "burgers": "biguer", "biguers": "biguer", "hambur": "biguer",
  "picante": "aji", "chile": "aji", "spicy": "aji",
  "pepinillos": "pepinillo", "pickles": "pepinillo", "pickle": "pepinillo",
  "cebollas": "cebolla", "onion": "cebolla", "aros": "cebolla",
  "queso": "queso", "cheese": "queso", "chedar": "cheddar", "mozarella": "mozzarella", "muzzarella": "mozzarella",
  "carne": "carne", "meat": "carne", "vegetariana": "veg", "vegetariano": "veg", "vegana": "veg", "vegano": "veg", "veggie": "veg",
  "mas pedida": "cheese bacon", "favorita": "cheese bacon", "suizo": "suiza", "crispi": "crispy", "tomy": "tommy", "fried": "fried onion",
  "combos": "combo", "menu": "combo",
};
const MULTI = Object.keys(SYNONYMS).filter((k) => k.includes(" ")).sort((a, b) => b.length - a.length);
function expandWords(q) {
  let s = ` ${norm(q)} `;
  MULTI.forEach((k) => { s = s.replace(new RegExp(` ${k} `, "g"), ` ${SYNONYMS[k]} `); });
  const drop = new Set();
  const words = [];
  const toks = s.trim().split(" ").filter(Boolean);
  for (let i = 0; i < toks.length; i++) {
    let w = SYNONYMS[toks[i]] && !toks[i].includes(" ") ? SYNONYMS[toks[i]] : toks[i];
    if ((w === "sin" || w === "without" || w === "no") && toks[i + 1]) { const n = SYNONYMS[toks[i + 1]] || toks[i + 1]; n.split(" ").forEach((x) => drop.add(x)); i++; continue; }
    w.split(" ").forEach((x) => words.push(x));
  }
  const STOP = new Set(["de", "la", "el", "una", "un", "con", "y", "quiero", "me", "das", "dame", "que", "tiene", "tienen", "para", "por", "favor", "los", "las", "lo", "en", "algo", "alguna", "hay", "mi", "una", "unas", "unos", "a"]);
  return { words: words.filter((w) => w.length > 1 && !STOP.has(w)), drop: [...drop] };
}
const hay = (it) => norm(`${nameKey(it)} ${it.desc || ""} ${it.kind === "drink" ? "bebida" : ""} ${it.kind === "side" ? "papas" : ""} ${it.kind === "extra" ? "extra" : ""} ${it.cat === "biguers" ? "biguer" : ""} ${it.kind === "combo" ? "combo" : ""} ${/kids/i.test(it.name) ? "kids" : ""}`);
const NK = new Map();
const nameKey = (it) => { if (!NK.has(it.id)) NK.set(it.id, `${norm(it.name)} ${expandWords(it.name).words.join(" ")}`); return NK.get(it.id); }; // "Cheese Bacon" also answers to "queso tocino"
const wordHit = (text, w) => new RegExp(`(^| )${w}`).test(text); // whole-word prefix match
const KIND_RANK = { main: 0, combo: 1, side: 2, drink: 3, extra: 4 };

function search(query) {
  const { words, drop } = expandWords(query);
  const wantsVeg = words.includes("veg") || drop.includes("carne");
  if (wantsVeg) return { results: [], note: "Todas nuestras Biguers llevan carne smasheada; no hay una opción sin carne publicada en el menú. Podés pedir papas fritas o consultar a la sucursal." };
  const sizeWord = words.find((w) => w === "simple" || w === "doble");
  const terms = words.filter((w) => w !== "simple" && w !== "doble");
  let list = Object.values(CAT).map((it) => {
    const h = hay(it); let score = 0;
    terms.forEach((w) => { if (wordHit(nameKey(it), w)) score += 3; else if (wordHit(h, w)) score += 1; });
    if (drop.some((d) => wordHit(h, d))) score = -1;
    return { it, score };
  }).filter((x) => x.score > 0);
  if (!terms.length && sizeWord) list = Object.values(CAT).filter((it) => it.kind === "main").map((it) => ({ it, score: 1 }));
  if (sizeWord) list = list.filter((x) => !x.it.size || norm(x.it.size) === sizeWord);
  // without explicit "combo", prefer plain mains over combo duplicates
  if (!words.includes("combo")) list = list.filter((x) => x.it.kind !== "combo");
  list.sort((a, b) => b.score - a.score || KIND_RANK[a.it.kind] - KIND_RANK[b.it.kind] || a.it.price - b.it.price);
  return { results: list.slice(0, 12).map(({ it }) => brief(it)) };
}
const brief = (it) => ({ id: it.id, name: it.name, price: it.price, price_text: money(it.price), kind: it.kind, size: it.size || null, desc: it.desc || undefined });

/* ---------------- resolve an item reference ---------------- */
function resolve(ref, size) {
  if (CAT[ref]) return applySize(CAT[ref], size);
  const { words } = expandWords(ref);
  const sizeWord = norm(size || "") || words.find((w) => w === "simple" || w === "doble");
  const wantCombo = words.includes("combo");
  const terms = words.filter((w) => w !== "simple" && w !== "doble" && w !== "combo" && w !== "biguer");
  const nums = (norm(ref).match(/\d+/g) || []);
  let cands = Object.values(CAT).filter((it) => {
    const n = norm(it.name);
    return terms.length && terms.every((w) => wordHit(n, w) || wordHit(hay(it), w));
  });
  { const byName = cands.filter((it) => terms.every((w) => wordHit(nameKey(it), w))); if (byName.length) cands = byName; } // a name match beats a description match
  if (nums.length) { const f = cands.filter((it) => nums.some((d) => norm(it.name).includes(d))); if (f.length) cands = f; }
  cands = cands.filter((it) => (wantCombo ? it.kind === "combo" : it.kind !== "combo") || !it.parent);
  if (sizeWord === "simple" || sizeWord === "doble") { const f = cands.filter((it) => !it.size || norm(it.size) === sizeWord); if (f.length) cands = f; else if (cands.some((c) => c.parent)) return { error: `${cands[0].name.replace(/ (Simple|Doble)$/, "")} no viene en ${sizeWord}.` }; }
  if (cands.length === 1) return { item: cands[0] };
  // same burger, both sizes → ask
  if (cands.length > 1) return { options: cands.slice(0, 6).map(brief) };
  return { error: `No encontré "${ref}" en el menú.` };
}
function applySize(it, size) {
  if (!size) return { item: it };
  const s = norm(size);
  if (!it.parent) return { item: it };
  const key = s.startsWith("d") ? "d" : "s";
  const id = it.id.replace(/-(s|d)(-combo)?$/, `-${key}$2`);
  if (CAT[id]) return { item: CAT[id] };
  return { error: `${it.name.replace(/ (Simple|Doble)$/, "")} no viene en ${s}.` };
}

/* ---------------- cart helpers ---------------- */
const total = (cart) => Object.entries(cart).reduce((a, [k, q]) => a + (CAT[k] ? CAT[k].price * q : 0), 0);
const cartView = (cart) => ({ lines: Object.entries(cart).map(([k, q]) => ({ id: k, name: CAT[k].name, qty: q, unit: CAT[k].price, line_total: CAT[k].price * q })), total: total(cart), total_text: money(total(cart)) });
function setCart(sess, next) {
  sess.state.prevCart = Object.assign({}, sess.state.cart);
  sess.state.cart = next;
  if (sess.state.stage === "awaiting_confirmation") { sess.state.stage = "browsing"; sess.state.token = null; }
  sess.emit({ type: "cart", cart: next });
}

/* ---------------- hours ---------------- */
function branchFind(name) {
  if (!name) return null;
  const n = norm(name);
  return B.branches.find((b) => b.id === name || norm(b.name) === n || norm(b.name).includes(n) || n.includes(norm(b.name)) || norm(b.name).split(" ").some((w) => w.length > 3 && n.includes(w))) || null;
}
function branchInfo(b, now) {
  const s = B.branchStatus(b, now);
  return { id: b.id, name: b.name, address: b.address, plus_code: b.plus || null, whatsapp: `+${b.whatsapp}`, maps: b.maps, open_now: s.open, closing_soon: !!s.closingSoon, status: s.label,
    hours: Object.fromEntries([2, 3, 4, 5, 6, 0, 1].map((d) => [B.DAYS[d], b.hours[d] ? b.hours[d].join("–") : "cerrado"])) };
}

/* ---------------- deals ---------------- */
function comboHints(cart) {
  const hints = [];
  const drinks = Object.keys(cart).filter((k) => CAT[k].kind === "drink");
  const fries = cart.papas || 0;
  Object.keys(cart).filter((k) => CAT[k].kind === "main").forEach((k) => {
    const combo = CAT[`${k}-combo`]; if (!combo) return;
    const cur = total(cart);
    if (fries && drinks.length) {
      const sep = CAT[k].price + CAT.papas.price + CAT[drinks[0]].price;
      const after = Object.assign({}, cart); swapApply(after, k, drinks[0]);
      hints.push({ type: "switch_to_combo", item: k, combo_id: combo.id, combo_name: combo.name, separately: sep, combo_price: combo.price, saving: sep - combo.price, total_if_accepted: total(after), total_now: cur });
    } else if (fries && !drinks.length) {
      const after = Object.assign({}, cart); swapApply(after, k, null);
      hints.push({ type: "almost_combo", item: k, combo_id: combo.id, combo_name: combo.name, extra_cost: total(after) - cur, gets: "la bebida", total_if_accepted: total(after), total_now: cur });
    }
  });
  return hints;
}
function swapApply(cart, mainId, drinkId) {
  const dec = (k) => { cart[k] -= 1; if (cart[k] <= 0) delete cart[k]; };
  dec(mainId); if (cart.papas) dec("papas"); if (drinkId && cart[drinkId]) dec(drinkId);
  const c = `${mainId}-combo`; cart[c] = (cart[c] || 0) + 1;
}

/* ---------------- order details ---------------- */
const phoneOk = (p) => /^[67]\d{7}$/.test(String(p || "").replace(/\D/g, "").replace(/^591/, ""));
const phoneNorm = (p) => String(p || "").replace(/\D/g, "").replace(/^591/, "");
function timeCheck(b, when, now) {
  const t = B.nowLocal(now); const h = b.hours[t.day];
  if (when === "asap") {
    if (!h) return `${b.name} hoy está cerrada (${B.branchStatus(b, now).label}).`;
    if (t.minutes >= B.toMin(h[1])) return `${b.name} ya cerró por hoy. ${B.branchStatus(b, now).label}.`;
    return null; // before opening: prepared at opening
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(when)) return "La hora tiene que ser HH:MM (por ejemplo 20:30) o 'lo antes posible'.";
  if (!h) return `${b.name} hoy está cerrada.`;
  const m = B.toMin(when);
  if (m < t.minutes) return `Las ${when} ya pasaron. Elegí una hora más tarde.`;
  if (m < B.toMin(h[0]) || m >= B.toMin(h[1])) return `${b.name} hoy atiende de ${h[0]} a ${h[1]}.`;
  return null;
}
function missing(o) {
  const m = [];
  if (!o.service) m.push("service");
  if (!o.branch) m.push("branch");
  if (o.service === "delivery" && !o.address && !o.location) m.push("address");
  if (!o.when) m.push("when");
  if (!o.name) m.push("name");
  if (!o.phone) m.push("phone");
  return m;
}
const tokenFor = (st) => crypto.createHash("sha256").update(JSON.stringify([Object.entries(st.cart).sort(), st.order])).digest("hex").slice(0, 16);

function waText(st, code, trackUrl) {
  const o = st.order, b = branchFind(o.branch);
  let t = `¡Hola BIGUER! 🍔 Pedido por BigIA ${o.service === "delivery" ? "con delivery" : "para recoger"} en ${b ? b.name : ""}.\n\n`;
  t += Object.entries(st.cart).map(([k, q]) => `• ${q}× ${CAT[k].name} — ${money(CAT[k].price * q)}`).join("\n");
  t += `\n*Total: ${money(total(st.cart))}*${o.service === "delivery" ? " + envío (por confirmar)" : ""}\n\n👤 ${o.name}\n📱 +591 ${o.phone}\n⏰ ${o.when === "asap" ? "Lo antes posible" : `A las ${o.when}`}`;
  if (o.address) t += `\n📍 ${o.address}${o.reference ? ` (${o.reference})` : ""}`;
  if (o.location) t += `\n📌 https://maps.google.com/?q=${o.location.lat},${o.location.lng}`;
  if (o.payment) t += `\n💵 ${o.payment}`;
  if (o.notes) t += `\n📝 ${o.notes}`;
  if (code) t += `\n\nPedido ${code}`;
  if (trackUrl) t += `\nSeguí tu Biguer: ${trackUrl}`;
  return t;
}

/* ---------------- state sanitising ---------------- */
function sanitizeState(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  const cleanCart = (c) => { const out = {}; let n = 0; Object.entries(c && typeof c === "object" ? c : {}).forEach(([k, q]) => { if (CAT[k] && n < MAX_LINES) { const v = Math.max(1, Math.min(MAX_QTY, parseInt(q, 10) || 0)); if (parseInt(q, 10) > 0) { out[k] = v; n++; } } }); return out; };
  const o = s.order && typeof s.order === "object" ? s.order : {};
  const str = (v, n) => (typeof v === "string" ? v.slice(0, n).trim() : undefined) || undefined;
  const order = {};
  if (o.service === "pickup" || (o.service === "delivery" && B.config.delivery)) order.service = o.service;
  const b = branchFind(str(o.branch, 40)); if (b) order.branch = b.id;
  if (o.when === "asap" || /^([01]\d|2[0-3]):[0-5]\d$/.test(o.when || "")) order.when = o.when;
  order.name = str(o.name, 60); order.address = str(o.address, 160); order.reference = str(o.reference, 120); order.notes = str(o.notes, 200); order.payment = str(o.payment, 40);
  if (phoneOk(o.phone)) order.phone = phoneNorm(o.phone);
  if (o.location && isFinite(o.location.lat) && isFinite(o.location.lng) && Math.abs(o.location.lat) <= 90 && Math.abs(o.location.lng) <= 180) order.location = { lat: +(+o.location.lat).toFixed(6), lng: +(+o.location.lng).toFixed(6) };
  Object.keys(order).forEach((k) => order[k] === undefined && delete order[k]);
  const history = (Array.isArray(s.history) ? s.history : []).slice(0, 3).map((h) => ({ id: str(h && h.id, 40), at: +h.at || 0, branch: (branchFind(h && h.branch) || {}).id, service: h && h.service === "delivery" ? "delivery" : "pickup", cart: cleanCart(h && h.cart), track: h && UUID.test(h.track || "") ? h.track : undefined })).filter((h) => Object.keys(h.cart).length);
  return {
    cart: cleanCart(s.cart), prevCart: s.prevCart ? cleanCart(s.prevCart) : null, order,
    stage: ["browsing", "awaiting_confirmation", "placed"].includes(s.stage) ? s.stage : "browsing",
    token: typeof s.token === "string" && /^[0-9a-f]{16}$/.test(s.token) ? s.token : null,
    upsold: !!s.upsold, newsShown: !!s.newsShown, history,
    placed: s.placed && typeof s.placed === "object" && /^[0-9a-f]{16}$/.test(s.placed.token || "") ? { token: s.placed.token, id: str(s.placed.id, 20), url: typeof s.placed.url === "string" && s.placed.url.startsWith("https://wa.me/") ? s.placed.url : undefined, track: UUID.test(s.placed.track || "") ? s.placed.track : undefined, total: +s.placed.total || 0, branch: str(s.placed.branch, 40) } : null,
  };
}

/* ---------------- tool definitions ---------------- */
const obj = (props, req) => ({ type: "object", properties: props, required: req || [], additionalProperties: false });
const TOOLS = [
  { name: "search_menu", description: "Busca en el menú por nombre, ingrediente o tipo (bebida, papas, extra, combo, simple/doble). Usalo antes de nombrar cualquier producto o precio.", input_schema: obj({ query: { type: "string" } }, ["query"]) },
  { name: "get_item_details", description: "Precio, tamaños, ingredientes y combo de un producto. Siempre incluye el aviso de alérgenos.", input_schema: obj({ item: { type: "string", description: "id o nombre" } }, ["item"]) },
  { name: "get_whats_new", description: "Novedades de BIGUER: nueva sucursal, la más pedida y el combo.", input_schema: obj({}) },
  { name: "get_branches", description: "Sucursales: dirección, horarios, si están abiertas ahora, WhatsApp.", input_schema: obj({ name: { type: "string" } }) },
  { name: "get_deals", description: "Promos vigentes y sugerencias según el carrito (convertir en combo). Usá total_if_accepted tal cual.", input_schema: obj({}) },
  { name: "cart_add", description: "Agrega productos al carrito. Acepta id o nombre; size 'simple' o 'doble'.", input_schema: obj({ items: { type: "array", items: obj({ item: { type: "string" }, qty: { type: "integer" }, size: { type: "string", enum: ["simple", "doble"] } }, ["item"]) } }, ["items"]) },
  { name: "cart_remove", description: "Quita un producto del carrito.", input_schema: obj({ item: { type: "string" } }, ["item"]) },
  { name: "cart_set_qty", description: "Cambia la cantidad de una línea (0 la quita).", input_schema: obj({ item: { type: "string" }, qty: { type: "integer" } }, ["item", "qty"]) },
  { name: "cart_clear", description: "Vacía el carrito.", input_schema: obj({}) },
  { name: "cart_view", description: "Muestra el carrito y el total.", input_schema: obj({}) },
  { name: "cart_undo", description: "Deshace el último cambio del carrito.", input_schema: obj({}) },
  { name: "cart_swap_to_combo", description: "Convierte una Biguer del carrito (con sus papas y bebida si están) en combo (+Bs 20 incluye papas y bebida).", input_schema: obj({ item: { type: "string", description: "id o nombre de la Biguer en el carrito" }, drink: { type: "string", description: "bebida elegida para el combo, opcional" } }, ["item"]) },
  { name: "suggest_upsell", description: "Una sola sugerencia por conversación (combo, bebida o extra).", input_schema: obj({}) },
  { name: "get_my_orders", description: "Últimos pedidos de este dispositivo (Mi Biguer de siempre).", input_schema: obj({}) },
  { name: "reorder", description: "Vuelve a cargar un pedido anterior (index 0 = el último).", input_schema: obj({ index: { type: "integer" } }, ["index"]) },
  { name: "set_order_details", description: "Guarda y valida datos del pedido. service: pickup. when: 'asap' o 'HH:MM'. phone: 8 dígitos bolivianos.", input_schema: obj({ service: { type: "string", enum: B.config.delivery ? ["pickup", "delivery"] : ["pickup"] }, branch: { type: "string" }, address: { type: "string" }, reference: { type: "string" }, when: { type: "string" }, name: { type: "string" }, phone: { type: "string" }, payment: { type: "string" }, notes: { type: "string" } }) },
  { name: "request_location", description: "Muestra el botón para compartir ubicación (solo delivery).", input_schema: obj({}) },
  { name: "prepare_order", description: "Verifica que todo esté completo y arma el resumen para confirmar. Después terminá tu turno y esperá el sí del cliente.", input_schema: obj({}) },
  { name: "place_order", description: "Envía el pedido. Solo después de un sí explícito del cliente al resumen.", input_schema: obj({ token: { type: "string" } }, ["token"]) },
  { name: "get_order_status", description: "Estado en vivo del último pedido (Seguí tu Biguer).", input_schema: obj({}) },
  { name: "handoff_to_human", description: "Pasa la conversación a una persona por WhatsApp (reclamos, reembolsos, eventos grandes, alergias severas, o tras 2 intentos fallidos).", input_schema: obj({ reason: { type: "string" }, summary: { type: "string" } }, ["reason"]) },
  { name: "show_options", description: "Muestra 2 a 4 botones de respuesta rápida.", input_schema: obj({ options: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 4 } }, ["options"]) },
  { name: "log_miss", description: "Registra algo que el cliente pidió y no supimos responder.", input_schema: obj({ text: { type: "string" }, reason: { type: "string" } }, ["text"]) },
];

/* ---------------- execution ---------------- */
function createSession(rawState, opts = {}) {
  const sess = { state: sanitizeState(rawState), events: [], now: opts.now || new Date(), backend: opts.backend || null, siteUrl: opts.siteUrl || "https://biguer.vercel.app", log: opts.log || ((x) => console.log(JSON.stringify(x))) };
  sess.emit = (ev) => { sess.events.push(ev); if (opts.onEvent) opts.onEvent(ev); };
  return sess;
}

async function runTool(name, input, sess) {
  const st = sess.state; input = input && typeof input === "object" ? input : {};
  switch (name) {
    case "search_menu": {
      const r = search(input.query);
      if (!r.results.length && !r.note) sess.log({ evt: "bigia_miss", text: String(input.query).slice(0, 100), reason: "search_empty" });
      return r;
    }
    case "get_item_details": {
      const r = resolve(String(input.item || ""));
      if (r.error || r.options) return r;
      const it = r.item, p = it.parent && B.menu[0].items.find((x) => x.id === it.parent);
      return Object.assign(brief(it), {
        base: it.cat === "biguers" ? B.base : undefined,
        sizes: p ? { simple: p.s, doble: p.d } : undefined,
        combo: p ? `Hacela combo por Bs ${B.comboUpgrade.price} más: incluye ${B.comboUpgrade.includes}.` : undefined,
        allergens: ALLERGEN,
      });
    }
    case "get_whats_new": {
      st.newsShown = true;
      const sa = B.branches.find((b) => b.id === "san-aurelio");
      return { news: [
        { what: "Nueva sucursal San Aurelio", detail: `${sa.address}. Abrió el 5 de diciembre de 2026.` },
        { what: "La más pedida: Cheese Bacon", detail: `El primer día en la San Aurelio se vendieron 250. Simple ${money(42)}, Doble ${money(52)}.` },
        { what: "Combo", detail: `Cualquier Biguer + papas + bebida por ${money(B.comboUpgrade.price)} más.` },
      ], weekly_promo_today: null };
    }
    case "get_branches": {
      const b = branchFind(input.name);
      if (input.name && !b) return { error: `No tenemos una sucursal "${input.name}".`, branches: B.branches.map((x) => x.name) };
      return { now: B.nowLocal(sess.now).hhmm, branches: (b ? [b] : B.branches).map((x) => branchInfo(x, sess.now)) };
    }
    case "get_deals": {
      return { combo_upgrade: { price: B.comboUpgrade.price, includes: B.comboUpgrade.includes, applies_to: "cualquier Biguer, Simple o Doble" },
        weekly_promo_today: null, monthly_special: null, cart_hints: comboHints(st.cart) };
    }
    case "cart_add": {
      const items = Array.isArray(input.items) ? input.items : [];
      const next = Object.assign({}, st.cart); const added = [], options = [], errors = [];
      for (const x of items) {
        const r = resolve(String(x.item || ""), x.size);
        if (r.error) { errors.push(r.error); continue; }
        if (r.options) { options.push({ for: x.item, options: r.options }); continue; }
        if (!next[r.item.id] && Object.keys(next).length >= MAX_LINES) { errors.push("Máximo 30 líneas por pedido."); continue; }
        const q = Math.max(1, Math.min(MAX_QTY, parseInt(x.qty, 10) || 1));
        next[r.item.id] = Math.min(MAX_QTY, (next[r.item.id] || 0) + q); added.push({ id: r.item.id, name: r.item.name, qty: q });
      }
      if (added.length) setCart(sess, next);
      if (options.length) sess.emit({ type: "options", options: options[0].options.slice(0, 4).map((o) => o.name) });
      return { added, ambiguous: options, errors, cart: cartView(st.cart) };
    }
    case "cart_remove": case "cart_set_qty": {
      const ref = String(input.item || "");
      const id = CAT[ref] ? ref : Object.keys(st.cart).find((k) => norm(CAT[k].name).includes(norm(ref)) || norm(ref).includes(norm(CAT[k].name)));
      if (!id || !st.cart[id]) return { error: "Ese producto no está en tu carrito.", cart: cartView(st.cart) };
      const next = Object.assign({}, st.cart); const q = name === "cart_remove" ? 0 : Math.max(0, Math.min(MAX_QTY, parseInt(input.qty, 10) || 0));
      if (q) next[id] = q; else delete next[id];
      setCart(sess, next); return { cart: cartView(st.cart) };
    }
    case "cart_clear": setCart(sess, {}); return { cart: cartView(st.cart) };
    case "cart_view": return { cart: cartView(st.cart) };
    case "cart_undo": {
      if (!st.prevCart) return { error: "No hay nada para deshacer." };
      const prev = st.prevCart; setCart(sess, prev); st.prevCart = null; return { cart: cartView(st.cart) };
    }
    case "cart_swap_to_combo": {
      const ref = String(input.item || "");
      const main = CAT[ref] && CAT[ref].kind === "main" ? ref : Object.keys(st.cart).find((k) => CAT[k].kind === "main" && (norm(CAT[k].name).includes(norm(ref)) || norm(ref).includes(norm(CAT[k].name.replace(/ (Simple|Doble)$/, "")))));
      if (!main || !st.cart[main]) return { error: "Esa Biguer no está en tu carrito." };
      const drinkInCart = Object.keys(st.cart).find((k) => CAT[k].kind === "drink");
      const before = total(st.cart); const next = Object.assign({}, st.cart); swapApply(next, main, drinkInCart || null);
      setCart(sess, next);
      const drinkName = drinkInCart ? CAT[drinkInCart].name : (input.drink ? (resolve(String(input.drink)).item || {}).name : null);
      if (drinkName) st.order.notes = [st.order.notes, `Bebida del combo: ${drinkName}`].filter(Boolean).join(" · ").slice(0, 200);
      return { swapped: CAT[`${main}-combo`].name, total_before: before, total_after: total(st.cart), drink: drinkName || "a elegir (preguntale cuál bebida quiere)", cart: cartView(st.cart) };
    }
    case "suggest_upsell": {
      if (st.upsold) return { suggestion: null, note: "Ya sugeriste algo en esta conversación." };
      st.upsold = true;
      const h = comboHints(st.cart); if (h.length) return { suggestion: h[0] };
      const main = Object.keys(st.cart).find((k) => CAT[k].kind === "main");
      if (main) return { suggestion: { type: "combo_upgrade", item: main, combo_id: `${main}-combo`, extra_cost: B.comboUpgrade.price, gets: B.comboUpgrade.includes, total_if_accepted: total(st.cart) + B.comboUpgrade.price } };
      const hasDrink = Object.keys(st.cart).some((k) => CAT[k].kind === "drink" || CAT[k].kind === "combo");
      if (Object.keys(st.cart).length && !hasDrink) return { suggestion: { type: "drink", item: "coca-cola", name: CAT["coca-cola"].name, price: 12, total_if_accepted: total(st.cart) + 12 } };
      if (Object.keys(st.cart).length) return { suggestion: { type: "extra", item: "x-tocino", name: CAT["x-tocino"].name, price: CAT["x-tocino"].price, total_if_accepted: total(st.cart) + CAT["x-tocino"].price } };
      return { suggestion: null };
    }
    case "get_my_orders": return { orders: st.history.map((h, i) => ({ index: i, id: h.id, when: h.at ? new Date(h.at).toISOString() : null, branch: (branchFind(h.branch) || {}).name, cart: cartView(h.cart) })) };
    case "reorder": {
      const h = st.history[parseInt(input.index, 10) || 0];
      if (!h) return { error: "No encontré pedidos anteriores en este dispositivo." };
      setCart(sess, Object.assign({}, h.cart)); if (h.branch) st.order.branch = h.branch; st.order.service = "pickup";
      return { loaded: true, branch: (branchFind(h.branch) || {}).name, cart: cartView(st.cart) };
    }
    case "set_order_details": {
      const o = Object.assign({}, st.order); const errors = [];
      if (input.service) { if (input.service === "pickup" || (input.service === "delivery" && B.config.delivery)) o.service = input.service; else errors.push("Por ahora solo tomamos pedidos para recoger en sucursal."); }
      if (input.branch) { const b = branchFind(input.branch); if (b) o.branch = b.id; else errors.push(`No existe la sucursal "${input.branch}". Tenemos ${B.branches.map((x) => x.name).join(" y ")}.`); }
      if (input.when) { const w = /^(asap|ya|ahora|lo antes posible)$/i.test(input.when.trim()) ? "asap" : input.when.trim().padStart(5, "0"); o.when = w; }
      if (input.phone) { if (phoneOk(input.phone)) o.phone = phoneNorm(input.phone); else errors.push("El WhatsApp tiene que tener 8 dígitos y empezar con 6 o 7."); }
      ["name", "address", "reference", "payment", "notes"].forEach((k) => { if (typeof input[k] === "string" && input[k].trim()) o[k] = input[k].trim().slice(0, k === "notes" ? 200 : 160); });
      if (o.branch && o.when) { const b = branchFind(o.branch); const e = timeCheck(b, o.when, sess.now); if (e) { errors.push(e); delete o.when; } }
      if (JSON.stringify(o) !== JSON.stringify(st.order) && st.stage === "awaiting_confirmation") { st.stage = "browsing"; st.token = null; }
      st.order = o;
      return { saved: o, errors, missing: missing(o) };
    }
    case "request_location":
      if (!B.config.delivery) return { error: "No hacemos delivery por ahora; el pedido es para recoger." };
      sess.emit({ type: "location" }); return { shown: true };
    case "prepare_order": {
      if (!Object.keys(st.cart).length) return { error: "El carrito está vacío." };
      const m = missing(st.order); if (m.length) return { error: "Faltan datos.", missing: m };
      const b = branchFind(st.order.branch); const e = timeCheck(b, st.order.when, sess.now); if (e) return { error: e };
      st.stage = "awaiting_confirmation"; st.token = tokenFor(st);
      const v = cartView(st.cart);
      const summary = v.lines.map((l) => `- ${l.qty}× ${l.name} — ${money(l.line_total)}`).join("\n") + `\n**Total: ${v.total_text}**${st.order.service === "delivery" ? " + envío (se confirma por WhatsApp)" : ""}\n${st.order.service === "delivery" ? `Delivery desde **${b.name}** a ${st.order.address || "tu ubicación compartida"}` : `Para recoger en **${b.name}**`} · ${st.order.when === "asap" ? "lo antes posible" : `a las ${st.order.when}`}\nA nombre de ${st.order.name} · +591 ${st.order.phone}${st.order.notes ? `\nNota: ${st.order.notes}` : ""}`;
      sess.emit({ type: "readback", summary });
      return { token: st.token, summary, total: v.total, instruction: "Mostrá el resumen, preguntá si confirma y TERMINÁ el turno. No digas que está confirmado." };
    }
    case "place_order": return placeOrder(sess, String(input.token || ""));
    case "get_order_status": {
      const last = st.history[0] || (st.placed && { id: st.placed.id, track: st.placed.track, branch: st.placed.branch });
      if (!last) return { error: "No encontré pedidos recientes en este dispositivo." };
      const b = branchFind(last.branch) || B.branches[0];
      sess.emit({ type: "handoff", url: `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(`¡Hola BIGUER! Consulto por mi pedido ${last.id || ""}`)}`, to: b.name });
      if (!last.track || !sess.backend) return { status: "unknown", note: "No tengo el estado en vivo de este pedido. Consultalo por WhatsApp con la sucursal.", code: last.id };
      const r = await sess.backend.trackOrder(last.track).catch(() => null);
      if (!r || r.error) return { status: "unknown", note: "No pude consultar el estado ahora. Probá por WhatsApp.", code: last.id };
      const url = `${sess.siteUrl}${B.config.trackPath}?t=${last.track}`;
      sess.emit({ type: "track", url, code: r.code });
      return { code: r.code, status: r.status, events: r.events, prep_minutes: r.store && r.store.prep_minutes };
    }
    case "handoff_to_human": {
      const b = branchFind(st.order.branch); const num = b ? b.whatsapp : B.config.callCenter;
      const text = `¡Hola BIGUER! Vengo de BigIA. Motivo: ${String(input.reason || "").slice(0, 120)}${input.summary ? `\n${String(input.summary).slice(0, 400)}` : ""}`;
      sess.emit({ type: "handoff", url: `https://wa.me/${num}?text=${encodeURIComponent(text)}`, to: b ? b.name : "BIGUER" });
      return { shown: true, to: b ? b.name : "BIGUER" };
    }
    case "show_options": {
      const opts = (Array.isArray(input.options) ? input.options : []).map((o) => String(o).slice(0, 40)).filter(Boolean).slice(0, 4);
      if (opts.length >= 2) sess.emit({ type: "options", options: opts });
      return { shown: opts.length >= 2 };
    }
    case "log_miss": sess.log({ evt: "bigia_miss", text: String(input.text || "").slice(0, 200), reason: String(input.reason || "").slice(0, 100) }); return { logged: true };
    default: return { error: `Herramienta desconocida: ${name}` };
  }
}

async function placeOrder(sess, token) {
  const st = sess.state;
  if (st.placed && st.placed.token === token) { // idempotent: a repeated yes returns the same order
    sess.emit({ type: "order", id: st.placed.id, url: st.placed.url, track: st.placed.track ? `${sess.siteUrl}${B.config.trackPath}?t=${st.placed.track}` : null, branch: st.placed.branch, total: st.placed.total });
    return { already_placed: true, id: st.placed.id };
  }
  if (st.stage !== "awaiting_confirmation" || !st.token || token !== st.token || tokenFor(st) !== token) return { error: "El pedido cambió o no fue preparado. Llamá a prepare_order de nuevo." };
  const b = branchFind(st.order.branch);
  let code = `BG-${token.slice(0, 5).toUpperCase()}`, trackToken = null, tot = total(st.cart);
  if (sess.backend) {
    const r = await sess.backend.placeOrder({ client_ref: `bigia-${token}-${st.order.phone}`, channel: "bigia", store: b.id, service: st.order.service, customer_name: st.order.name, customer_phone: st.order.phone,
      address: st.order.address || null, reference: st.order.reference || null, lat: st.order.location ? st.order.location.lat : null, lng: st.order.location ? st.order.location.lng : null,
      scheduled_for: st.order.when === "asap" ? null : st.order.when, notes: st.order.notes || null, items: Object.entries(st.cart).map(([id, qty]) => ({ id, qty })) }).catch((e) => ({ unreachable: true, e: String(e) }));
    if (r && r.ok) { code = r.code; trackToken = r.tracking_token; tot = +r.total || tot; }
    else if (r && r.error) { st.stage = "browsing"; st.token = null; return { error: businessError(r.error) }; }
    else sess.log({ evt: "bigia_backend_unreachable", code });
  }
  const trackUrl = trackToken ? `${sess.siteUrl}${B.config.trackPath}?t=${trackToken}` : null;
  const url = `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(waText(st, code, trackUrl))}`;
  const entry = { id: code, at: sess.now.getTime(), branch: b.id, service: st.order.service, cart: Object.assign({}, st.cart), track: trackToken || undefined };
  st.stage = "placed"; st.placed = { token, id: code, url, track: trackToken || undefined, total: tot, branch: b.name };
  st.history = [entry].concat(st.history).slice(0, 3);
  sess.emit({ type: "order", id: code, url, track: trackUrl, branch: b.name, total: tot, entry });
  return { placed: true, id: code, total: tot, branch: b.name, instruction: "Decile que toque el botón verde para enviar el pedido por WhatsApp a la sucursal." };
}
function businessError(code) {
  const c = String(code);
  if (c.startsWith("sold_out:")) return `Se agotó ${c.slice(9)} en esta sucursal. Ofrecé otra Biguer.`;
  return ({ store_paused: "La sucursal pausó los pedidos por un momento. Ofrecé la otra sucursal.", pickup_unavailable: "Esta sucursal no toma pedidos para recoger ahora.", delivery_unavailable: "No hay delivery.", invalid_phone: "El número de WhatsApp no es válido.", rate_limited: "Demasiados pedidos seguidos de este número; esperá unos minutos.", customer_blocked: "No podemos tomar este pedido por acá; derivá a WhatsApp." })[c] || "No se pudo registrar el pedido.";
}

const YES = /^(si|sii+|sip|dale|ok|okay|okey|listo|confirmo|confirmar|confirmado|de una|claro|va|vale|perfecto|correcto|yes|sure|go|mandalo|manda|envialo|hacelo|esta bien|todo bien|asi esta bien)\b/;
const NOT = /\b(no|pero|cambi|quita|saca|agrega|suma|espera|mejor|aunque|falta|menos|mas)\b/;
function isYes(text) {
  const t = norm(text).replace(/\bsi\b confirmar/, "si");
  if (!t || t.length > 60) return false;
  return YES.test(t) && !NOT.test(t.replace(/^si /, ""));
}

module.exports = { TOOLS, runTool, createSession, sanitizeState, isYes, search, resolve, comboHints, total, waText, tokenFor, CAT, B, ALLERGEN };
