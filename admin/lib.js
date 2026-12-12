/* Shared helpers for the backoffice: Supabase client, labels, formatting, UI primitives. */
const CFG = window.BIGUER_CONFIG || {};
export const TZ = "America/La_Paz";
export const configured = !!(CFG.supabaseUrl && CFG.supabaseKey && window.supabase);
export const sb = configured ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true } }) : null;
export const siteUrl = CFG.siteUrl || location.origin;

// Filled by app.js after login.
export const S = { staff: null, stores: [], menu: [], reasons: [], storeFilter: localStorage.getItem("bo_store") || "" };

export const STATUS = {
  new: "Nuevo", confirmed: "Confirmado", preparing: "Preparando", on_grill: "En plancha", ready: "Listo",
  out_for_delivery: "En camino", delivered: "Entregado", cancelled: "Cancelado",
};
export const NEXT_LABEL = { new: "Confirmar", confirmed: "Empezar", preparing: "A la plancha", on_grill: "¡Listo!", ready: null, out_for_delivery: "Entregar" };
export const CHANNEL = { web: "Web", bigia: "BigIA", whatsapp: "WhatsApp", phone: "Teléfono", walk_in: "Mostrador", other: "Otro" };
export const SERVICE = { pickup: "Para recoger", delivery: "Delivery", dine_in: "En el local" };
export const PAYMENT = { cash: "Efectivo", qr: "QR", card: "Tarjeta", other: "Otro" };
export const PAY_STATUS = { pending: "Pendiente", paid: "Pagado", refunded: "Devuelto" };
export const ROLE = { owner: "Dueño", admin: "Administrador", manager: "Encargado", cashier: "Caja", kitchen: "Cocina", rider: "Repartidor" };
export const STAGES = ["new", "confirmed", "preparing", "on_grill", "ready", "out_for_delivery", "delivered"];

export function nextStatus(o) {
  if (o.status === "ready") return o.service === "delivery" ? { s: "out_for_delivery", label: "Despachar" } : { s: "delivered", label: "Entregar" };
  const i = STAGES.indexOf(o.status);
  if (i < 0 || o.status === "delivered") return null;
  return { s: STAGES[i + 1], label: NEXT_LABEL[o.status] };
}

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const money = (n) => `Bs ${Number(n || 0).toLocaleString("es-BO", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
export const time = (iso) => (iso ? new Intl.DateTimeFormat("es-BO", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ }).format(new Date(iso)) : "");
export const dateTime = (iso) => (iso ? new Intl.DateTimeFormat("es-BO", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ }).format(new Date(iso)) : "");
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()); // YYYY-MM-DD
export const minutesSince = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
export const storeName = (id) => (S.stores.find((s) => s.id === id) || {}).name || id || "Todas";
export const can = (...roles) => !!S.staff && roles.includes(S.staff.role);
export const isAdmin = () => can("owner", "admin");
export const myStores = () => (isAdmin() ? S.stores : S.stores.filter((s) => s.id === S.staff.store_id));
export const waLink = (phone, text) => `https://wa.me/${String(phone || "").replace(/\D/g, "")}?text=${encodeURIComponent(text || "")}`;

const ERR = {
  store_paused: "La sucursal tiene los pedidos pausados.", delivery_unavailable: "Esta sucursal no tiene delivery activo.", pickup_unavailable: "Esta sucursal no toma pedidos para recoger.",
  invalid_phone: "El teléfono no es válido (8 dígitos).", missing_address: "Falta la dirección.", missing_name: "Falta el nombre.", rate_limited: "Demasiados pedidos seguidos de ese número.",
  customer_blocked: "Ese cliente está bloqueado.", invalid_items: "El pedido no tiene productos.", unknown_store: "Sucursal desconocida.", forbidden_store: "No tenés acceso a esa sucursal.",
  not_staff: "Tu usuario no tiene acceso.", role_forbidden: "Tu rol no puede hacer ese cambio.", closed_needs_manager: "Solo un encargado puede reabrir un pedido cerrado.",
  cancel_reason_required: "Elegí un motivo de cancelación.", cancel_note_required: "Escribí una nota para el motivo “Otro”.", cancel_needs_manager: "El pedido ya está en cocina: solo un encargado puede cancelarlo.",
  recall_needs_manager: "Solo un encargado puede volver un pedido atrás.", not_delivery: "Ese pedido no es delivery.", forbidden: "No tenés permiso.", only_owner: "Solo el dueño puede hacer eso.",
  weak_password: "La contraseña debe tener al menos 8 caracteres.", invalid_email: "Correo no válido.", email_taken: "Ese correo ya tiene un usuario.", cannot_demote_self: "No podés quitarte tu propio rol ni desactivarte.",
  not_found: "No encontrado.", invalid_channel: "Canal no permitido.", "Invalid login credentials": "Correo o contraseña incorrectos.",
};
export function errMsg(e) {
  const m = String((e && (e.message || e.error_description || e.error)) || e || "");
  if (m.startsWith("sold_out:")) return `Agotado: ${m.slice(9)}`;
  if (m.startsWith("unknown_item:")) return `Producto inactivo o desconocido: ${m.slice(13)}`;
  if (/Failed to fetch|NetworkError|network/i.test(m)) return "Sin conexión. Revisá internet e intentá de nuevo.";
  if (/permission denied|row-level security/i.test(m)) return "No tenés permiso para eso.";
  return ERR[m] || m || "Algo salió mal.";
}

export function toast(text, err) {
  const t = document.createElement("div"); t.className = `toast${err ? " err" : ""}`; t.textContent = text;
  document.getElementById("toasts").append(t); setTimeout(() => t.remove(), err ? 5200 : 3200);
}

let openLayer = null;
function layer(cls, html, onClose) {
  closeLayer();
  const scrim = document.createElement("div"); scrim.className = "scrim";
  const box = document.createElement("div"); box.className = cls; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
  box.innerHTML = `<button class="x" type="button" aria-label="Cerrar">×</button>${html}`;
  const prev = document.activeElement;
  const close = () => { scrim.remove(); box.remove(); document.removeEventListener("keydown", key); openLayer = null; if (onClose) onClose(); if (prev && prev.focus) prev.focus(); };
  const key = (e) => { if (e.key === "Escape") close(); };
  scrim.onclick = close; box.querySelector(".x").onclick = close; document.addEventListener("keydown", key);
  document.body.append(scrim, box); openLayer = close;
  (box.querySelector("input,select,textarea,button:not(.x)") || box.querySelector(".x")).focus();
  return { el: box, close };
}
export const closeLayer = () => { if (openLayer) openLayer(); };
export const drawer = (html, onClose) => layer("drawer", html, onClose);
export const modal = (html, onClose) => layer("modal", html, onClose);
export function confirmBox(text, okLabel = "Sí") {
  return new Promise((res) => {
    const m = modal(`<h2>¿Seguro?</h2><p>${esc(text)}</p><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-no>Cancelar</button><button class="btn btn--primary" data-ok>${esc(okLabel)}</button></div>`, () => res(false));
    m.el.querySelector("[data-no]").onclick = () => m.close();
    m.el.querySelector("[data-ok]").onclick = () => { res(true); m.close(); };
  });
}

export function csv(name, rows) {
  if (!rows.length) return toast("No hay datos para exportar.");
  const cols = Object.keys(rows[0]);
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const body = [cols.map(q).join(","), ...rows.map((r) => cols.map((c) => q(r[c])).join(","))].join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function storeSelect(id = "storeSel", allowAll = true) {
  const list = myStores();
  if (list.length === 1 && !isAdmin()) return `<select id="${id}" aria-label="Sucursal" disabled><option value="${esc(list[0].id)}">${esc(list[0].name)}</option></select>`;
  return `<select id="${id}" aria-label="Sucursal">${allowAll ? '<option value="">Todas las sucursales</option>' : ""}${list.map((s) => `<option value="${esc(s.id)}"${S.storeFilter === s.id ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select>`;
}
export function currentStore(sel) { const v = sel ? sel.value : S.storeFilter; return isAdmin() ? v : S.staff.store_id; }
export function rememberStore(v) { S.storeFilter = v || ""; localStorage.setItem("bo_store", S.storeFilter); }

/* store open/closed now, from stores.hours {"0":["18:00","22:45"]} */
export function storeOpenNow(st) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.find((p) => p.type === "weekday").value);
  const mins = (+parts.find((p) => p.type === "hour").value % 24) * 60 + +parts.find((p) => p.type === "minute").value;
  const h = (st.hours || {})[day]; if (!h) return false;
  const m = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  return mins >= m(h[0]) && mins < m(h[1]);
}
export function storeState(st) {
  if (st.is_paused && (!st.paused_until || new Date(st.paused_until) > new Date())) return { label: "Pausada", cls: "s-cancelled" };
  return storeOpenNow(st) ? { label: "Abierta", cls: "s-ready" } : { label: "Cerrada", cls: "s-delivered" };
}

/* Simple SVG bar chart: [{label, value}] */
export function barChart(data, { h = 180, fmt = (v) => v } = {}) {
  if (!data.length) return '<p class="empty">Sin datos en este rango.</p>';
  const w = Math.max(320, data.length * 34), max = Math.max(...data.map((d) => +d.value), 1), bw = (w - 30) / data.length;
  return `<svg class="chart" viewBox="0 0 ${w} ${h + 34}" role="img" aria-label="Gráfico">${data.map((d, i) => {
    const bh = Math.round((+d.value / max) * h), x = 20 + i * bw;
    return `<g><title>${esc(d.label)}: ${esc(fmt(d.value))}</title><rect x="${x + 3}" y="${h - bh + 8}" width="${Math.max(4, bw - 6)}" height="${bh}" rx="5" fill="#F79837"></rect><text x="${x + bw / 2}" y="${h + 26}" text-anchor="middle">${esc(d.label)}</text></g>`;
  }).join("")}</svg>`;
}
export function hbars(rows, fmt = (v) => v) {
  if (!rows.length) return '<p class="empty">Sin datos.</p>';
  const max = Math.max(...rows.map((r) => +r.value), 1);
  return `<div class="bars">${rows.map((r) => `<div class="row"><span>${esc(r.label)}</span><div class="bar" style="width:${Math.max(2, (+r.value / max) * 100)}%"></div><span class="num">${esc(fmt(r.value))}</span></div>`).join("")}</div>`;
}
