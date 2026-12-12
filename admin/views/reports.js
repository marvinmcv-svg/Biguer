/* Reports: date range + store, KPI tiles vs targets, charts, top items, cancel reasons, CSV. */
import { sb, S, esc, money, toast, errMsg, csv, storeSelect, currentStore, rememberStore, today, barChart, hbars, CHANNEL, SERVICE, STATUS, storeName, dateTime } from "../lib.js";

const TARGET = { prep: 15, door: 20, delivery: 40, cancelled: 3, late: 20 };
const shift = (d, n) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

export async function mount(el) {
  const t = today();
  el.innerHTML = `<div class="head"><h1>Reportes</h1><div class="tools">
    <div class="seg" role="group" aria-label="Rango rápido"><button data-r="0">Hoy</button><button data-r="6" aria-pressed="true">7 días</button><button data-r="29">30 días</button></div>
    <input type="date" id="from" value="${shift(t, -6)}" aria-label="Desde"><input type="date" id="to" value="${t}" aria-label="Hasta">
    ${storeSelect("storeSel")}<button class="btn" id="csv">CSV de pedidos</button></div></div><div id="out"></div>`;
  const $ = (s) => el.querySelector(s), out = $("#out");
  el.querySelectorAll("[data-r]").forEach((b) => b.onclick = () => { $("#from").value = shift(t, -+b.dataset.r); $("#to").value = t; el.querySelectorAll("[data-r]").forEach((x) => x.setAttribute("aria-pressed", x === b)); load(); });
  ["#from", "#to"].forEach((s) => $(s).onchange = load);
  $("#storeSel").onchange = () => { rememberStore($("#storeSel").value); load(); };

  const tile = (label, value, cls = "", note = "") => `<div class="tile ${cls}"><span>${label}</span><b>${value}</b>${note ? `<small>${note}</small>` : ""}</div>`;
  const lvl = (v, target, lowerIsBetter = true) => v == null ? "" : lowerIsBetter ? (v <= target ? "good" : v <= target * 1.3 ? "warn" : "bad") : "";

  async function load() {
    out.innerHTML = '<div class="spinner" style="margin:40px auto"></div>';
    const { data: r, error } = await sb.rpc("report_summary", { p_from: $("#from").value, p_to: $("#to").value, p_store: currentStore($("#storeSel")) || null });
    if (error) { out.innerHTML = `<div class="card empty">${esc(errMsg(error))}</div>`; return; }
    const hours = Array.from({ length: 24 }, (_, h) => ({ label: `${h}h`, value: (r.by_hour.find((x) => x.hour === h) || {}).orders || 0 })).filter((x, h) => h >= 16 || x.value);
    out.innerHTML = `<div class="tiles">
      ${tile("Pedidos", r.orders)}${tile("Ventas", money(r.revenue))}${tile("Ticket promedio", money(r.avg_ticket))}${tile("Clientes", r.customers, "", `${r.new_customers} nuevos`)}
      ${tile("Preparación", r.avg_prep_min != null ? `${r.avg_prep_min}′` : "—", lvl(r.avg_prep_min, TARGET.prep), `meta ≤ ${TARGET.prep}′ (confirmado → listo)`)}
      ${tile("Salida", r.avg_out_door_min != null ? `${r.avg_out_door_min}′` : "—", lvl(r.avg_out_door_min, TARGET.door), `meta ≤ ${TARGET.door}′`)}
      ${tile("Entrega", r.avg_delivery_min != null ? `${r.avg_delivery_min}′` : "—", lvl(r.avg_delivery_min, TARGET.delivery), `meta ≤ ${TARGET.delivery}′`)}
      ${tile("Cancelados", `${r.cancelled_pct}%`, lvl(r.cancelled_pct, TARGET.cancelled), `${r.cancelled} ${r.cancelled === 1 ? "pedido" : "pedidos"} · meta < ${TARGET.cancelled}%`)}
      ${tile("Tarde (> 45′)", r.late_pct != null ? `${r.late_pct}%` : "—", lvl(r.late_pct, TARGET.late), `meta < ${TARGET.late}%`)}</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
        <div class="card"><h3>Ventas por día</h3>${barChart(r.by_day.map((d) => ({ label: d.day.slice(8, 10), value: d.revenue })), { fmt: money })}</div>
        <div class="card"><h3>Pedidos por hora</h3>${barChart(hours)}</div>
        <div class="card"><h3>Por sucursal</h3>${hbars(r.by_store.map((x) => ({ label: storeName(x.store), value: x.revenue })), money)}</div>
        <div class="card"><h3>Por canal</h3>${hbars(r.by_channel.map((x) => ({ label: CHANNEL[x.channel] || x.channel, value: x.orders })))}</div>
        <div class="card"><h3>Por servicio</h3>${hbars(r.by_service.map((x) => ({ label: SERVICE[x.service] || x.service, value: x.orders })))}</div>
        <div class="card"><h3>Motivos de cancelación</h3>${hbars(r.cancel_reasons.map((x) => ({ label: x.reason, value: x.count })))}</div>
      </div>
      <div class="card" style="margin-top:14px"><h3>Top productos</h3><table><thead><tr><th>Producto</th><th>Cant.</th><th>Ventas</th></tr></thead><tbody>${r.top_items.map((i) => `<tr><td>${esc(i.item)}</td><td class="num">${i.qty}</td><td class="num">${money(i.revenue)}</td></tr>`).join("") || '<tr><td colspan="3" class="muted">Sin ventas en este rango.</td></tr>'}</tbody></table></div>`;
  }
  $("#csv").onclick = async () => {
    let q = sb.from("orders").select("code, order_no, business_day, created_at, store_id, channel, service, status, customer_name, customer_phone, subtotal, delivery_fee, discount, total, payment_method, payment_status, cancel_reason")
      .gte("business_day", $("#from").value).lte("business_day", $("#to").value).order("created_at").limit(10000);
    const st = currentStore($("#storeSel")); if (st) q = q.eq("store_id", st);
    const { data, error } = await q; if (error) return toast(errMsg(error), true);
    csv(`pedidos-biguer-${$("#from").value}_${$("#to").value}.csv`, data.map((o) => ({ ...o, store_id: storeName(o.store_id), channel: CHANNEL[o.channel], service: SERVICE[o.service], status: STATUS[o.status], created_at: dateTime(o.created_at) })));
  };
  await load();
}
