/* Manual order entry (phone, walk-in, WhatsApp, other). Priced by the server. */
import { sb, S, esc, money, toast, errMsg, CHANNEL, PAYMENT, myStores, isAdmin } from "../lib.js";

const KIND = { main: "Biguers", combo: "Combos", side: "Papas", drink: "Bebidas", extra: "Extras" };

export async function mount(el) {
  const cart = {}; let kind = "main", customer = null;
  const ref = `bo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const stores = myStores();
  el.innerHTML = `<div class="head"><h1>Nuevo pedido</h1></div>
  <div class="two">
    <div class="card grid">
      <input id="q" type="search" placeholder="Buscar producto… (ej. cheese doble)" aria-label="Buscar producto">
      <div class="seg" role="group" aria-label="Categoría">${Object.entries(KIND).map(([k, v]) => `<button data-kind="${k}" aria-pressed="${k === kind}">${v}</button>`).join("")}</div>
      <div class="picker" id="picker"></div>
    </div>
    <form class="card grid" id="f" novalidate>
      <h2>Pedido</h2>
      <div class="ticket" id="ticket"></div>
      <div class="form-grid">
        <label>Teléfono<input name="phone" inputmode="tel" placeholder="7XXXXXXX" autocomplete="off"></label>
        <label>Nombre<input name="name" autocomplete="off"></label>
      </div>
      <p class="small muted" id="known"></p>
      <div class="form-grid">
        <label>Sucursal<select name="store">${stores.map((s) => `<option value="${esc(s.id)}"${S.storeFilter === s.id ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>
        <label>Canal<select name="channel">${["phone", "whatsapp", "walk_in", "other"].map((c) => `<option value="${c}">${CHANNEL[c]}</option>`).join("")}</select></label>
        <label>Servicio<select name="service"><option value="pickup">Para recoger</option><option value="dine_in">En el local</option><option value="delivery">Delivery</option></select></label>
        <label>Hora (opcional)<input name="when" type="time"></label>
        <label>Pago<select name="payment"><option value="">—</option>${Object.entries(PAYMENT).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
      </div>
      <div class="grid" id="addr" hidden><label>Dirección<input name="address"></label><label>Referencia<input name="reference"></label></div>
      <label>Notas<textarea name="notes" placeholder="Sin cebolla, salsa aparte…"></textarea></label>
      <p class="form-msg" id="msg" role="alert"></p>
      <button class="btn btn--primary btn--big" type="submit">Registrar pedido</button>
    </form>
  </div>`;
  const f = el.querySelector("#f"), picker = el.querySelector("#picker"), q = el.querySelector("#q");

  function drawPicker() {
    const term = q.value.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const list = S.menu.filter((m) => m.active && (term ? `${m.name} ${m.description || ""}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(term) : m.kind === kind));
    picker.innerHTML = list.map((m) => `<button type="button" data-id="${esc(m.id)}">${esc(m.name)}<span>${money(m.price)}</span></button>`).join("") || '<p class="muted">Sin resultados.</p>';
  }
  function drawTicket() {
    const lines = Object.entries(cart);
    const sub = lines.reduce((a, [id, n]) => a + (S.menu.find((m) => m.id === id) || {}).price * n, 0);
    el.querySelector("#ticket").innerHTML = lines.length ? lines.map(([id, n]) => { const m = S.menu.find((x) => x.id === id); return `<div class="line"><span>${esc(m.name)}</span><span class="qty"><button type="button" data-dec="${id}" aria-label="Menos">−</button><b class="num">${n}</b><button type="button" data-inc="${id}" aria-label="Más">+</button></span><span class="num">${money(m.price * n)}</span></div>`; }).join("") + `<div class="line"><b>Subtotal</b><span></span><b class="num">${money(sub)}</b></div><p class="small muted">El precio final lo calcula el sistema con el menú vigente.</p>` : '<p class="muted">Tocá productos para agregarlos.</p>';
  }
  el.querySelectorAll("[data-kind]").forEach((b) => b.onclick = () => { kind = b.dataset.kind; q.value = ""; el.querySelectorAll("[data-kind]").forEach((x) => x.setAttribute("aria-pressed", x === b)); drawPicker(); });
  q.oninput = drawPicker;
  picker.onclick = (e) => { const b = e.target.closest("[data-id]"); if (!b) return; cart[b.dataset.id] = Math.min(50, (cart[b.dataset.id] || 0) + 1); drawTicket(); };
  el.querySelector("#ticket").onclick = (e) => {
    const inc = e.target.closest("[data-inc]"), dec = e.target.closest("[data-dec]");
    if (inc) cart[inc.dataset.inc] = Math.min(50, cart[inc.dataset.inc] + 1);
    if (dec) { cart[dec.dataset.dec]--; if (cart[dec.dataset.dec] <= 0) delete cart[dec.dataset.dec]; }
    drawTicket();
  };
  f.service.onchange = () => { el.querySelector("#addr").hidden = f.service.value !== "delivery"; };

  // phone lookup → known customer + last address
  let lt;
  f.phone.oninput = () => {
    clearTimeout(lt); lt = setTimeout(async () => {
      const d = f.phone.value.replace(/\D/g, "").slice(-8); customer = null; el.querySelector("#known").textContent = "";
      if (d.length !== 8) return;
      const { data } = await sb.from("customers").select("id, name, orders_count, last_order_at, notes, allergies, blocked").eq("phone", `+591${d}`).maybeSingle();
      if (!data) { el.querySelector("#known").textContent = "Cliente nuevo."; return; }
      customer = data; if (!f.name.value) f.name.value = data.name || "";
      const { data: ad } = await sb.from("customer_addresses").select("address, reference").eq("customer_id", data.id).order("last_used_at", { ascending: false }).limit(1);
      if (ad && ad[0]) { f.address.value = f.address.value || ad[0].address; f.reference.value = f.reference.value || ad[0].reference || ""; }
      el.querySelector("#known").innerHTML = `${data.blocked ? "⛔ <b>Cliente bloqueado.</b> " : ""}Cliente conocido · ${data.orders_count} pedidos${data.allergies ? ` · ⚠ Alergias: ${esc(data.allergies)}` : ""}${data.notes ? ` · ${esc(data.notes)}` : ""}`;
    }, 300);
  };

  f.onsubmit = async (e) => {
    e.preventDefault();
    const msg = el.querySelector("#msg"); msg.textContent = "";
    if (!Object.keys(cart).length) { msg.textContent = "Agregá al menos un producto."; return; }
    const btn = f.querySelector("[type=submit]"); btn.disabled = true;
    const payload = { client_ref: ref, channel: f.channel.value, store: f.store.value, service: f.service.value, customer_name: f.name.value.trim() || null,
      customer_phone: f.phone.value.trim() || null, address: f.address.value.trim() || null, reference: f.reference.value.trim() || null,
      scheduled_for: f.when.value || null, notes: f.notes.value.trim() || null, items: Object.entries(cart).map(([id, qty]) => ({ id, qty })) };
    const { data, error } = await sb.rpc("place_order", { payload });
    btn.disabled = false;
    if (error) { msg.textContent = errMsg(error); return; }
    if (f.payment.value) await sb.from("orders").update({ payment_method: f.payment.value }).eq("code", data.code);
    toast(`Pedido ${data.code} (#${data.order_no}) registrado · ${money(data.total)}`);
    location.hash = "#/pedidos";
  };
  if (!isAdmin() && !stores.length) f.innerHTML = '<p class="empty">Tu usuario no tiene sucursal asignada.</p>';
  drawPicker(); drawTicket();
}
