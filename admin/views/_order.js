/* Order detail drawer, shared by Pedidos, Hoy and Clientes. */
import { sb, S, esc, money, time, dateTime, drawer, toast, errMsg, STATUS, CHANNEL, SERVICE, PAYMENT, PAY_STATUS, nextStatus, storeName, can, waLink, siteUrl, STAGES } from "../lib.js";

export async function setStatus(order, status, note, reason) {
  const { error } = await sb.rpc("set_order_status", { p_order: order.id, p_status: status, p_note: note || null, p_cancel_reason: reason || null });
  if (error) { toast(errMsg(error), true); return false; }
  toast(`${order.code}: ${STATUS[status]}`); return true;
}

export async function openOrder(id, onChange) {
  const [{ data: o, error }, { data: items }, { data: events }] = await Promise.all([
    sb.from("orders").select("*").eq("id", id).single(),
    sb.from("order_items").select("*").eq("order_id", id).order("id"),
    sb.from("order_events").select("*").eq("order_id", id).order("created_at"),
  ]);
  if (error) return toast(errMsg(error), true);
  const riders = can("owner", "admin", "manager", "cashier") && o.service === "delivery"
    ? ((await sb.from("staff").select("user_id, full_name").eq("role", "rider").eq("active", true)).data || []) : [];
  const nx = nextStatus(o);
  const mgr = can("owner", "admin", "manager");
  const trackUrl = `${siteUrl}/seguimiento/?t=${o.tracking_token}`;
  const maps = o.lat && o.lng ? `https://www.google.com/maps?q=${o.lat},${o.lng}` : o.address ? `https://www.google.com/maps/search/${encodeURIComponent(o.address + ", Santa Cruz de la Sierra")}` : null;
  const canEditOps = can("owner", "admin", "manager", "cashier");

  const d = drawer(`
    <h2>${esc(o.code)} ${o.order_no ? `<span class="muted">#${o.order_no}</span>` : ""}</h2>
    <p style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">
      <span class="pill s-${o.status}">${STATUS[o.status]}</span><span class="pill">${SERVICE[o.service]}</span><span class="pill">${CHANNEL[o.channel]}</span>
      <span class="pill">${esc(storeName(o.store_id))}</span>${o.possible_duplicate ? '<span class="pill dup">⚠ posible duplicado</span>' : ""}
    </p>
    ${o.scheduled_for ? `<p><b>Programado:</b> ${time(o.scheduled_for)}</p>` : ""}
    <div class="section"><h3>Productos</h3>
      <table><tbody>${(items || []).map((i) => `<tr><td>${i.qty}×</td><td>${esc(i.name)}${i.notes ? `<br><small class="muted">${esc(i.notes)}</small>` : ""}</td><td class="num" style="text-align:right">${money(i.line_total)}</td></tr>`).join("")}
      ${+o.delivery_fee ? `<tr><td></td><td>Envío</td><td class="num" style="text-align:right">${money(o.delivery_fee)}</td></tr>` : ""}
      ${+o.discount ? `<tr><td></td><td>Descuento</td><td class="num" style="text-align:right">− ${money(o.discount)}</td></tr>` : ""}
      <tr><td></td><td><b>Total</b></td><td class="num" style="text-align:right"><b>${money(o.total)}</b></td></tr></tbody></table>
      ${o.notes ? `<p><b>Nota:</b> ${esc(o.notes)}</p>` : ""}
    </div>
    <div class="section"><h3>Cliente</h3>
      <dl class="kv"><dt>Nombre</dt><dd>${esc(o.customer_name || "—")}</dd><dt>Teléfono</dt><dd>${esc(o.customer_phone || "—")}</dd>
      ${o.address ? `<dt>Dirección</dt><dd>${esc(o.address)}${o.reference ? `<br><small>${esc(o.reference)}</small>` : ""}${maps ? `<br><a href="${maps}" target="_blank" rel="noopener">Abrir en el mapa ↗</a>` : ""}</dd>` : ""}
      ${o.nit_ci ? `<dt>NIT/CI</dt><dd>${esc(o.nit_ci)} ${esc(o.razon_social || "")}</dd>` : ""}</dl>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${o.customer_phone ? `<a class="btn btn--wa btn--sm" target="_blank" rel="noopener" href="${waLink(o.customer_phone, `¡Hola ${(o.customer_name || "").split(" ")[0]}! Te escribimos de BIGUER por tu pedido ${o.code}.`)}">WhatsApp al cliente</a>` : ""}
        <button class="btn btn--sm" data-copy>Copiar link de seguimiento</button>
      </div>
    </div>
    <div class="section"><h3>Estado</h3>
      ${nx && !(can("kitchen") && !["confirmed", "preparing", "on_grill", "ready"].includes(nx.s)) && !(can("rider") && !["out_for_delivery", "delivered"].includes(nx.s)) ? `<button class="btn btn--primary btn--big" data-next>${esc(nx.label)}</button>` : ""}
      <ol class="timeline">${(events || []).map((e) => `<li><span class="pill s-${e.status}">${STATUS[e.status]}</span><span class="num">${dateTime(e.created_at)}</span>${e.note ? `<span class="muted small">${esc(e.note)}</span>` : ""}</li>`).join("")}</ol>
      ${o.status === "cancelled" ? `<p><b>Motivo:</b> ${esc((S.reasons.find((r) => r.code === o.cancel_reason) || {}).label || o.cancel_reason || "")}</p>` : ""}
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${mgr && o.status !== "new" ? `<select data-recall aria-label="Volver a"><option value="">Volver a…</option>${STAGES.filter((s) => STAGES.indexOf(s) < STAGES.indexOf(o.status) || o.status === "cancelled").map((s) => `<option value="${s}">${STATUS[s]}</option>`).join("")}</select>` : ""}
        ${o.status !== "cancelled" && o.status !== "delivered" && !can("kitchen", "rider") ? '<button class="btn btn--danger btn--sm" data-cancel>Cancelar pedido</button>' : ""}
      </div>
    </div>
    ${canEditOps ? `<form class="section" data-ops><h3>Pago y despacho</h3>
      <div class="form-grid">
        <label>Método<select name="payment_method"><option value="">—</option>${Object.entries(PAYMENT).map(([k, v]) => `<option value="${k}"${o.payment_method === k ? " selected" : ""}>${v}</option>`).join("")}</select></label>
        <label>Estado del pago<select name="payment_status">${Object.entries(PAY_STATUS).map(([k, v]) => `<option value="${k}"${o.payment_status === k ? " selected" : ""}>${v}</option>`).join("")}</select></label>
        <label>Cambio para (Bs)<input name="cash_change_for" type="number" min="0" step="1" value="${o.cash_change_for ?? ""}"></label>
        ${o.service === "delivery" ? `<label>Repartidor<select name="rider_id"><option value="">—</option>${riders.map((r) => `<option value="${r.user_id}"${o.rider_id === r.user_id ? " selected" : ""}>${esc(r.full_name)}</option>`).join("")}</select></label>
        <label>Envío (Bs)<input name="delivery_fee" type="number" min="0" step="1" value="${o.delivery_fee}"></label>` : ""}
        ${mgr ? `<label>Descuento (Bs)<input name="discount" type="number" min="0" step="1" value="${o.discount}"></label>` : ""}
      </div>
      <label>Notas<textarea name="notes">${esc(o.notes || "")}</textarea></label>
      <button class="btn btn--primary" type="submit">Guardar</button></form>` : ""}
  `);
  const el = d.el, done = () => { d.close(); if (onChange) onChange(); };
  el.querySelector("[data-copy]").onclick = async () => { try { await navigator.clipboard.writeText(trackUrl); toast("Link copiado"); } catch { prompt("Link de seguimiento", trackUrl); } };
  const nb = el.querySelector("[data-next]"); if (nb) nb.onclick = async () => { nb.disabled = true; if (await setStatus(o, nx.s)) done(); else nb.disabled = false; };
  const rc = el.querySelector("[data-recall]"); if (rc) rc.onchange = async () => { if (rc.value && await setStatus(o, rc.value, "Vuelto atrás")) done(); };
  const cb = el.querySelector("[data-cancel]"); if (cb) cb.onclick = () => cancelFlow(o, done);
  const f = el.querySelector("[data-ops]");
  if (f) f.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(f), patch = {};
    for (const [k, v] of fd.entries()) patch[k] = v === "" ? null : ["cash_change_for", "delivery_fee", "discount"].includes(k) ? +v : v;
    if (patch.delivery_fee === null) patch.delivery_fee = 0; if (patch.discount === null && "discount" in patch) patch.discount = 0;
    if (!patch.payment_status) delete patch.payment_status;
    const { error } = await sb.from("orders").update(patch).eq("id", o.id);
    if (error) toast(errMsg(error), true); else { toast("Guardado"); done(); }
  };
}

export function cancelFlow(o, done) {
  const d = drawer(`<h2>Cancelar ${esc(o.code)}</h2><form class="grid" data-f>
    <label>Motivo<select name="reason" required><option value="">Elegí un motivo</option>${S.reasons.map((r) => `<option value="${r.code}">${esc(r.label)}</option>`).join("")}</select></label>
    <label>Nota<textarea name="note" placeholder="Obligatoria si el motivo es “Otro”"></textarea></label>
    <button class="btn btn--danger btn--big" type="submit">Cancelar pedido</button></form>`);
  d.el.querySelector("[data-f]").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    if (await setStatus(o, "cancelled", f.note.value, f.reason.value)) { d.close(); if (done) done(); }
  };
}
