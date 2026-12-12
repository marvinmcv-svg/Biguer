/* Today: KPIs, live counts per status, store status, latest orders. */
import { sb, S, esc, money, time, STATUS, SERVICE, CHANNEL, storeSelect, currentStore, rememberStore, today, storeState } from "../lib.js";
import { openOrder } from "./_order.js";

export async function mount(el) {
  el.innerHTML = `<div class="head"><h1>Hoy</h1><div class="tools">${storeSelect("storeSel")}</div></div>
    <div class="tiles" id="kpi"></div>
    <div class="two"><div class="card"><h2>Últimos pedidos</h2><div class="table-wrap" id="latest" style="margin-top:10px"></div></div>
    <div class="grid"><div class="card"><h2>En curso</h2><div id="live" style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap"></div></div>
    <div class="card"><h2>Sucursales</h2><div id="stores" style="margin-top:10px" class="grid"></div></div></div></div>`;
  const sel = el.querySelector("#storeSel");
  sel.onchange = () => { rememberStore(sel.value); load(); };

  async function load() {
    const store = currentStore(sel), d = today();
    const [rep, open, latest, st] = await Promise.all([
      sb.rpc("report_summary", { p_from: d, p_to: d, p_store: store || null }),
      (() => { let q = sb.from("orders").select("status").not("status", "in", "(delivered,cancelled)"); if (store) q = q.eq("store_id", store); return q; })(),
      (() => { let q = sb.from("orders").select("id, code, order_no, status, service, channel, total, created_at, customer_name, store_id").eq("business_day", d).order("created_at", { ascending: false }).limit(12); if (store) q = q.eq("store_id", store); return q; })(),
      sb.from("stores").select("*").order("sort"),
    ]);
    const r = rep.data || {};
    el.querySelector("#kpi").innerHTML = [
      ["Pedidos", r.orders ?? 0], ["Ventas", money(r.revenue)], ["Ticket promedio", money(r.avg_ticket)],
      ["Cancelados", `${r.cancelled ?? 0} <small>${r.cancelled_pct ?? 0}%</small>`], ["Clientes", r.customers ?? 0], ["Prep. promedio", r.avg_prep_min != null ? `${r.avg_prep_min}′` : "—"],
    ].map(([k, v]) => `<div class="tile"><span>${k}</span><b>${v}</b></div>`).join("");
    const counts = {}; (open.data || []).forEach((o) => { counts[o.status] = (counts[o.status] || 0) + 1; });
    el.querySelector("#live").innerHTML = ["new", "confirmed", "preparing", "on_grill", "ready", "out_for_delivery"].map((s) => `<a href="#/pedidos" class="pill s-${s}" style="font-size:.9rem;padding:8px 12px;text-decoration:none">${STATUS[s]} · ${counts[s] || 0}</a>`).join("");
    S.stores = st.data || S.stores;
    el.querySelector("#stores").innerHTML = S.stores.map((s) => { const x = storeState(s); return `<div style="display:flex;justify-content:space-between;align-items:center"><b>${esc(s.name)}</b><span class="pill ${x.cls}">${x.label}</span></div>${s.is_paused && s.pause_reason ? `<small class="muted">${esc(s.pause_reason)}</small>` : ""}`; }).join("");
    const rows = latest.data || [];
    el.querySelector("#latest").innerHTML = rows.length ? `<table><thead><tr><th>#</th><th>Código</th><th>Hora</th><th>Cliente</th><th>Tipo</th><th>Estado</th><th>Total</th></tr></thead><tbody>${rows.map((o) => `<tr class="click" data-id="${o.id}"><td>${o.order_no ?? ""}</td><td>${esc(o.code)}</td><td class="num">${time(o.created_at)}</td><td>${esc(o.customer_name || "")}</td><td>${SERVICE[o.service]} · ${CHANNEL[o.channel]}</td><td><span class="pill s-${o.status}">${STATUS[o.status]}</span></td><td class="num">${money(o.total)}</td></tr>`).join("")}</tbody></table>` : '<p class="empty">Todavía no hay pedidos hoy.</p>';
  }
  el.querySelector("#latest").addEventListener("click", (e) => { const tr = e.target.closest("tr[data-id]"); if (tr) openOrder(tr.dataset.id, load); });
  let t; const soon = () => { clearTimeout(t); t = setTimeout(load, 400); };
  const ch = sb.channel(`bo-today-${Date.now()}`).on("postgres_changes", { event: "*", schema: "public", table: "orders" }, soon)
    .on("postgres_changes", { event: "*", schema: "public", table: "stores" }, soon).subscribe();
  const poll = setInterval(load, 60000);
  await load();
  return () => { sb.removeChannel(ch); clearInterval(poll); clearTimeout(t); };
}
