/* CRM: segments, search, filters, CSV, profile with history, favourites and editable notes. */
import { sb, S, esc, money, dateTime, drawer, toast, errMsg, csv, STATUS, storeName } from "../lib.js";
import { openOrder } from "./_order.js";

const SEG = { vip: "VIP", frequent: "Frecuente", risk: "En riesgo", new: "Nuevo", occasional: "Ocasional", lost: "Perdido", none: "Sin pedidos" };
const VIP_SPENT = 1000; // Bs — VIP if spent ≥ this or in the top 10 %
const days = (iso) => (iso ? (Date.now() - new Date(iso).getTime()) / 86400000 : Infinity);

export async function mount(el) {
  let all = [], seg = "", sort = "last";
  el.innerHTML = `<div class="head"><h1>Clientes</h1><div class="tools">
    <input id="q" type="search" placeholder="Buscar nombre o teléfono" aria-label="Buscar">
    <select id="seg" aria-label="Segmento"><option value="">Todos los segmentos</option>${Object.entries(SEG).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
    <select id="store" aria-label="Sucursal preferida"><option value="">Cualquier sucursal</option>${S.stores.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("")}</select>
    <select id="tag" aria-label="Etiqueta"><option value="">Cualquier etiqueta</option></select>
    <label class="check small"><input type="checkbox" id="optin"> Acepta promos</label>
    <select id="sort" aria-label="Orden"><option value="last">Último pedido</option><option value="spent">Más gasto</option><option value="count">Más pedidos</option><option value="name">Nombre</option></select>
    <button class="btn" id="csv">Exportar CSV</button></div></div>
    <div class="tiles" id="segs"></div><div class="table-wrap" id="list"></div>`;
  const $ = (s) => el.querySelector(s);

  const { data, error } = await sb.from("customers").select("*").order("last_order_at", { ascending: false, nullsFirst: false }).limit(5000);
  if (error) { $("#list").innerHTML = `<div class="card empty">${esc(errMsg(error))}</div>`; return; }
  all = data || [];
  const spentSorted = all.map((c) => +c.total_spent).sort((a, b) => b - a);
  const top10 = spentSorted[Math.max(0, Math.floor(spentSorted.length * 0.1) - 1)] || Infinity;
  all.forEach((c) => {
    const d = days(c.last_order_at), n = c.orders_count;
    c._seg = !n ? "none" : (+c.total_spent >= VIP_SPENT || (+c.total_spent >= top10 && n >= 2)) ? "vip" : d > 60 ? "lost" : n >= 3 && d < 30 ? "frequent" : n >= 2 && d >= 30 ? "risk" : n === 1 ? "new" : "occasional";
  });
  const tags = [...new Set(all.flatMap((c) => c.tags || []))].sort();
  $("#tag").insertAdjacentHTML("beforeend", tags.map((t) => `<option>${esc(t)}</option>`).join(""));
  const counts = {}; all.forEach((c) => { counts[c._seg] = (counts[c._seg] || 0) + 1; });
  $("#segs").innerHTML = Object.entries(SEG).map(([k, v]) => `<button class="tile" data-seg="${k}" style="text-align:left;border-top:0;border-right:0;border-bottom:0;cursor:pointer"><span>${v}</span><b>${counts[k] || 0}</b></button>`).join("");
  $("#segs").onclick = (e) => { const b = e.target.closest("[data-seg]"); if (b) { seg = seg === b.dataset.seg ? "" : b.dataset.seg; $("#seg").value = seg; draw(); } };

  function filtered() {
    const q = $("#q").value.trim().toLowerCase(), st = $("#store").value, tag = $("#tag").value, opt = $("#optin").checked;
    let l = all.filter((c) => (!seg || c._seg === seg) && (!st || c.preferred_store === st) && (!tag || (c.tags || []).includes(tag)) && (!opt || c.marketing_opt_in)
      && (!q || `${c.name || ""} ${c.phone}`.toLowerCase().includes(q)));
    const by = { last: (a, b) => days(a.last_order_at) - days(b.last_order_at), spent: (a, b) => b.total_spent - a.total_spent, count: (a, b) => b.orders_count - a.orders_count, name: (a, b) => (a.name || "").localeCompare(b.name || "") }[sort];
    return l.sort(by);
  }
  function draw() {
    const l = filtered();
    $("#list").innerHTML = l.length ? `<table><thead><tr><th>Cliente</th><th>Teléfono</th><th>Segmento</th><th>Pedidos</th><th>Gasto</th><th>Último</th><th>Sucursal</th></tr></thead><tbody>${l.slice(0, 500).map((c) => `<tr class="click" data-id="${c.id}"><td>${esc(c.name || "—")}${c.blocked ? " ⛔" : ""}${(c.tags || []).map((t) => ` <span class="pill">${esc(t)}</span>`).join("")}</td><td class="num">${esc(c.phone)}</td><td>${SEG[c._seg]}</td><td class="num">${c.orders_count}</td><td class="num">${money(c.total_spent)}</td><td>${dateTime(c.last_order_at)}</td><td>${esc(storeName(c.preferred_store))}</td></tr>`).join("")}</tbody></table>${l.length > 500 ? `<p class="muted small">Mostrando 500 de ${l.length}. Usá la búsqueda o exportá el CSV.</p>` : ""}` : '<div class="card empty">No hay clientes con ese filtro.</div>';
  }
  ["#q", "#store", "#tag", "#optin"].forEach((s) => $(s).addEventListener("input", draw));
  $("#seg").onchange = () => { seg = $("#seg").value; draw(); };
  $("#sort").onchange = () => { sort = $("#sort").value; draw(); };
  $("#csv").onclick = () => csv(`clientes-biguer-${new Date().toISOString().slice(0, 10)}.csv`, filtered().map((c) => ({ nombre: c.name, telefono: c.phone, segmento: SEG[c._seg], pedidos: c.orders_count, gasto_bs: c.total_spent, primer_pedido: c.first_order_at, ultimo_pedido: c.last_order_at, sucursal: storeName(c.preferred_store), acepta_promos: c.marketing_opt_in ? "sí" : "no", etiquetas: (c.tags || []).join(" "), nit_ci: c.nit_ci, razon_social: c.razon_social })));
  $("#list").onclick = (e) => { const tr = e.target.closest("tr[data-id]"); if (tr) profile(all.find((c) => c.id === tr.dataset.id)); };
  draw();

  async function profile(c) {
    const [{ data: orders }, { data: addrs }] = await Promise.all([
      sb.from("orders").select("id, code, status, total, created_at, store_id").eq("customer_id", c.id).order("created_at", { ascending: false }).limit(50),
      sb.from("customer_addresses").select("*").eq("customer_id", c.id).order("last_used_at", { ascending: false }),
    ]);
    const ids = (orders || []).map((o) => o.id);
    const { data: items } = ids.length ? await sb.from("order_items").select("name, qty").in("order_id", ids) : { data: [] };
    const fav = {}; (items || []).forEach((i) => { fav[i.name] = (fav[i.name] || 0) + i.qty; });
    const favs = Object.entries(fav).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const d = drawer(`<h2>${esc(c.name || c.phone)}</h2><p class="muted">${esc(c.phone)} · ${SEG[c._seg]}</p>
      <div class="tiles"><div class="tile"><span>Pedidos</span><b>${c.orders_count}</b></div><div class="tile"><span>Gasto</span><b>${money(c.total_spent)}</b></div><div class="tile"><span>Ticket prom.</span><b>${money(c.orders_count ? c.total_spent / c.orders_count : 0)}</b></div></div>
      <div class="section"><h3>Favoritos</h3>${favs.length ? favs.map(([n, q]) => `<span class="pill">${esc(n)} × ${q}</span>`).join(" ") : '<p class="muted">—</p>'}</div>
      <div class="section"><h3>Direcciones</h3>${(addrs || []).map((a) => `<p class="small">${esc(a.address)}${a.reference ? ` · ${esc(a.reference)}` : ""}</p>`).join("") || '<p class="muted">—</p>'}</div>
      <form class="section" data-f><h3>Ficha</h3><div class="form-grid">
        <label>Nombre<input name="name" value="${esc(c.name || "")}"></label><label>Correo<input name="email" type="email" value="${esc(c.email || "")}"></label>
        <label>Cumpleaños<input name="birthday" type="date" value="${esc(c.birthday || "")}"></label><label>Otro teléfono<input name="alt_phone" value="${esc(c.alt_phone || "")}"></label>
        <label>NIT / CI<input name="nit_ci" value="${esc(c.nit_ci || "")}"></label><label>Razón social<input name="razon_social" value="${esc(c.razon_social || "")}"></label></div>
        <label>Alergias<input name="allergies" value="${esc(c.allergies || "")}"></label>
        <label>Etiquetas (separadas por coma)<input name="tags" value="${esc((c.tags || []).join(", "))}"></label>
        <label>Notas<textarea name="notes">${esc(c.notes || "")}</textarea></label>
        <label class="check"><input type="checkbox" name="marketing_opt_in"${c.marketing_opt_in ? " checked" : ""}> Acepta recibir promos</label>
        <label class="check"><input type="checkbox" name="blocked"${c.blocked ? " checked" : ""}> Bloqueado (no puede pedir por la web ni BigIA)</label>
        <button class="btn btn--primary" type="submit">Guardar</button></form>
      <div class="section"><h3>Historial</h3><table><tbody>${(orders || []).map((o) => `<tr class="click" data-o="${o.id}"><td>${esc(o.code)}</td><td>${dateTime(o.created_at)}</td><td><span class="pill s-${o.status}">${STATUS[o.status]}</span></td><td class="num">${money(o.total)}</td></tr>`).join("") || '<tr><td class="muted">Sin pedidos</td></tr>'}</tbody></table></div>`);
    d.el.querySelector("table:last-of-type").onclick = (e) => { const tr = e.target.closest("tr[data-o]"); if (tr) openOrder(tr.dataset.o); };
    d.el.querySelector("[data-f]").onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      const patch = { name: f.name.value.trim() || null, email: f.email.value.trim() || null, birthday: f.birthday.value || null, alt_phone: f.alt_phone.value.trim() || null,
        nit_ci: f.nit_ci.value.trim() || null, razon_social: f.razon_social.value.trim() || null, allergies: f.allergies.value.trim() || null, notes: f.notes.value.trim() || null,
        tags: f.tags.value.split(",").map((t) => t.trim()).filter(Boolean), marketing_opt_in: f.marketing_opt_in.checked, blocked: f.blocked.checked };
      if (patch.marketing_opt_in && !c.marketing_opt_in) { patch.opt_in_at = new Date().toISOString(); patch.opt_in_source = "backoffice"; }
      const { error } = await sb.from("customers").update(patch).eq("id", c.id);
      if (error) return toast(errMsg(error), true);
      Object.assign(c, patch); toast("Cliente actualizado"); draw(); d.close();
    };
  }
}
