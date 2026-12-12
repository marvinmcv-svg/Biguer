/* Live kanban board per store. Realtime + refetch on reconnect/visibility + 60 s safety poll. */
import { sb, S, esc, money, time, minutesSince, STATUS, CHANNEL, SERVICE, nextStatus, storeSelect, currentStore, rememberStore, can, today } from "../lib.js";
import { openOrder, setStatus } from "./_order.js";

const COLS_PICKUP = ["new", "confirmed", "preparing", "on_grill", "ready"];
const COLS_DELIVERY = ["new", "confirmed", "preparing", "on_grill", "ready", "out_for_delivery"];

export async function mount(el) {
  let orders = [], items = {}, seen = new Set(), flow = "all", first = true;
  el.innerHTML = `<div class="head"><h1>Pedidos</h1><div class="tools">${storeSelect("storeSel")}
    <div class="seg" role="group" aria-label="Tipo"><button data-flow="all" aria-pressed="true">Todos</button><button data-flow="pickup" aria-pressed="false">Para recoger</button><button data-flow="delivery" aria-pressed="false">Delivery</button></div>
    ${can("owner", "admin", "manager", "cashier") ? '<a class="btn btn--accent" href="#/nuevo">➕ Nuevo</a>' : ""}</div></div>
    <div class="board" id="board" aria-live="polite"></div><p class="muted small" id="foot"></p>`;
  const sel = el.querySelector("#storeSel"), board = el.querySelector("#board");
  sel.onchange = () => { rememberStore(sel.value); load(); };
  el.querySelectorAll("[data-flow]").forEach((b) => b.onclick = () => { flow = b.dataset.flow; el.querySelectorAll("[data-flow]").forEach((x) => x.setAttribute("aria-pressed", x === b)); draw(); });

  async function load() {
    const store = currentStore(sel);
    // open orders + anything closed today (delivered column shows today's last ones)
    let q = sb.from("orders").select("id, code, order_no, status, service, channel, store_id, created_at, scheduled_for, total, customer_name, possible_duplicate, rider_id")
      .or(`status.not.in.(delivered,cancelled),business_day.eq.${today()}`).order("created_at", { ascending: true }).limit(300);
    if (store) q = q.eq("store_id", store);
    if (can("rider")) q = q.eq("service", "delivery");
    const { data, error } = await q;
    if (error) { board.innerHTML = `<div class="card empty">${esc(error.message)}</div>`; return; }
    orders = data || [];
    const ids = orders.filter((o) => !items[o.id]).map((o) => o.id);
    if (ids.length) {
      const { data: it } = await sb.from("order_items").select("order_id, name, qty").in("order_id", ids);
      const got = {}; (it || []).forEach((i) => { (got[i.order_id] = got[i.order_id] || []).push(i); });
      ids.forEach((id) => { items[id] = got[id] || []; }); // replace, never append: loads can overlap
    }
    if (!first) orders.forEach((o) => { if (!seen.has(o.id)) o._fresh = true; });
    orders.forEach((o) => seen.add(o.id)); first = false;
    draw();
    el.querySelector("#foot").textContent = `Actualizado ${time(new Date().toISOString())}`;
  }

  function card(o) {
    const age = minutesSince(o.created_at), cls = ["delivered", "cancelled", "ready"].includes(o.status) ? "" : age >= 20 ? "red" : age >= 10 ? "amber" : "";
    const nx = nextStatus(o);
    const kitchenOk = !nx || !can("kitchen") || ["confirmed", "preparing", "on_grill", "ready"].includes(nx.s);
    const riderOk = !nx || !can("rider") || ["out_for_delivery", "delivered"].includes(nx.s);
    return `<article class="oc ${cls}${o._fresh ? " flash" : ""}" data-id="${o.id}" tabindex="0" aria-label="Pedido ${esc(o.code)}">
      <div class="oc__top"><span class="oc__no">#${o.order_no ?? "–"}</span><span class="oc__age" title="Minutos desde que entró">${age}′</span></div>
      <div class="small"><b>${esc(o.code)}</b> · ${esc((o.customer_name || "").split(" ")[0])} · ${money(o.total)}</div>
      ${o.scheduled_for ? `<div class="small">⏰ Para las <b>${time(o.scheduled_for)}</b></div>` : ""}
      <ul>${(items[o.id] || []).map((i) => `<li>${i.qty}× ${esc(i.name)}</li>`).join("")}</ul>
      <div class="oc__tags"><span class="pill">${SERVICE[o.service]}</span><span class="pill">${CHANNEL[o.channel]}</span>${o.possible_duplicate ? '<span class="pill dup">⚠ posible duplicado</span>' : ""}</div>
      ${nx && kitchenOk && riderOk ? `<button class="btn btn--primary" data-next="${nx.s}">${esc(nx.label)}</button>` : ""}
    </article>`;
  }

  function draw() {
    const list = orders.filter((o) => flow === "all" || o.service === flow);
    const cols = (flow === "pickup" ? COLS_PICKUP : COLS_DELIVERY).concat(["delivered"]);
    board.innerHTML = cols.map((c) => {
      let inCol = list.filter((o) => o.status === c);
      if (c === "delivered") inCol = inCol.slice(-8).reverse();
      return `<section class="col" aria-label="${STATUS[c]}"><h3>${STATUS[c]} <span class="count">${inCol.length}</span></h3>${inCol.map(card).join("") || '<p class="muted small" style="padding:0 6px">—</p>'}</section>`;
    }).join("");
  }

  board.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-next]"), c = e.target.closest(".oc");
    if (!c) return;
    const o = orders.find((x) => x.id === c.dataset.id);
    if (b) { b.disabled = true; if (await setStatus(o, b.dataset.next)) load(); else b.disabled = false; return; }
    openOrder(o.id, load);
  });
  board.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.classList.contains("oc")) openOrder(e.target.dataset.id, load); });

  let t = null; const soon = () => { clearTimeout(t); t = setTimeout(load, 250); };
  const ch = sb.channel(`bo-orders-${Date.now()}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, soon)
    .subscribe((status) => { if (status === "SUBSCRIBED") load(); });
  const vis = () => { if (!document.hidden) load(); };
  const online = () => load();
  document.addEventListener("visibilitychange", vis); window.addEventListener("online", online);
  const poll = setInterval(load, 60000);
  const tick = setInterval(draw, 30000); // refresh age timers
  await load();
  return () => { sb.removeChannel(ch); clearInterval(poll); clearInterval(tick); clearTimeout(t); document.removeEventListener("visibilitychange", vis); window.removeEventListener("online", online); };
}
