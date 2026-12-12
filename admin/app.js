/* Backoffice shell: login, staff row, role-filtered nav, hash router with lazy views, new-order alerts. */
import { sb, S, configured, esc, ROLE, toast, errMsg, closeLayer, storeName } from "./lib.js";

const ROUTES = [
  { path: "hoy", label: "Hoy", ico: "📊", roles: ["owner", "admin", "manager"], view: "today" },
  { path: "pedidos", label: "Pedidos", ico: "🍔", roles: ["owner", "admin", "manager", "cashier", "kitchen", "rider"], view: "orders" },
  { path: "nuevo", label: "Nuevo pedido", ico: "➕", roles: ["owner", "admin", "manager", "cashier"], view: "new-order" },
  { path: "clientes", label: "Clientes", ico: "👥", roles: ["owner", "admin", "manager", "cashier"], view: "customers" },
  { path: "sucursales", label: "Sucursales", ico: "📍", roles: ["owner", "admin", "manager"], view: "branches" },
  { path: "agotados", label: "Agotados", ico: "🚫", roles: ["owner", "admin", "manager", "cashier", "kitchen"], view: "availability" },
  { path: "menu", label: "Menú", ico: "📋", roles: ["owner", "admin"], view: "menu" },
  { path: "reportes", label: "Reportes", ico: "📈", roles: ["owner", "admin", "manager", "cashier"], view: "reports" },
  { path: "equipo", label: "Equipo", ico: "🧑‍🍳", roles: ["owner", "admin"], view: "team" },
  { path: "auditoria", label: "Auditoría", ico: "🔎", roles: ["owner", "admin"], view: "audit" },
  { path: "cuenta", label: "Mi cuenta", ico: "🙂", roles: ["owner", "admin", "manager", "cashier", "kitchen", "rider"], view: "account" },
];
const $ = (s) => document.querySelector(s);
let cleanup = null, alertsChannel = null, unseen = 0;

function show(id) { ["login", "shell"].forEach((x) => { $(`#${x}`).hidden = x !== id; }); $("#boot").hidden = true; }

async function boot() {
  if (!configured) {
    show("login");
    $("#loginForm").innerHTML = `<img src="/assets/img/logo.png" alt="BIGUER" width="72" height="72"><h1>Backoffice</h1><p>El backoffice se activa cuando se conecta Supabase.</p><p class="muted small">Completá <code>supabaseUrl</code> y <code>supabaseKey</code> en <code>js/config.js</code> (ver README).</p><a class="btn" href="/">Volver al sitio</a>`;
    return;
  }
  const { data } = await sb.auth.getSession();
  if (data.session) await enter(); else show("login");
  sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") location.reload(); });
}

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector("button"); btn.disabled = true; $("#loginMsg").textContent = "";
  const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
  btn.disabled = false;
  if (error) { $("#loginMsg").textContent = errMsg(error); return; }
  await enter();
});

async function enter() {
  const { data: u } = await sb.auth.getUser();
  const { data: staff } = await sb.from("staff").select("*").eq("user_id", u.user.id).maybeSingle();
  if (!staff || !staff.active) { await sb.auth.signOut({ scope: "local" }); show("login"); $("#loginMsg").textContent = "Tu usuario no tiene acceso al backoffice."; return; }
  S.staff = staff;
  const [st, mi, cr] = await Promise.all([
    sb.from("stores").select("*").order("sort"),
    sb.from("menu_items").select("*").order("sort"),
    sb.from("cancel_reasons").select("*").order("sort"),
  ]);
  S.stores = st.data || []; S.menu = mi.data || []; S.reasons = cr.data || [];
  if (!S.storeFilter && staff.store_id) S.storeFilter = staff.store_id;
  $("#me").innerHTML = `<b>${esc(staff.full_name)}</b><br>${esc(ROLE[staff.role])}${staff.store_id ? ` · ${esc(storeName(staff.store_id))}` : ""}<br><button class="btn btn--sm btn--ghost" id="logout" style="margin-top:8px;color:inherit;border-color:rgba(252,244,196,.3)">Salir</button>`;
  $("#logout").onclick = () => sb.auth.signOut();
  show("shell");
  listenNewOrders();
  window.addEventListener("hashchange", route);
  route();
}

function allowed() { return ROUTES.filter((r) => r.roles.includes(S.staff.role)); }
function renderNav(active) {
  $("#nav").innerHTML = allowed().map((r) => `<a href="#/${r.path}"${r.path === active ? ' aria-current="page"' : ""}><span class="ico" aria-hidden="true">${r.ico}</span><span>${esc(r.label)}</span>${r.path === "pedidos" && unseen ? `<span class="badge">${unseen}</span>` : ""}</a>`).join("");
}

async function route() {
  closeLayer();
  const list = allowed();
  const path = location.hash.replace(/^#\/?/, "").split("?")[0];
  const r = list.find((x) => x.path === path) || list[0];
  if (r.path !== path) { history.replaceState(null, "", `#/${r.path}`); }
  if (r.path === "pedidos") { unseen = 0; updateTitle(); }
  renderNav(r.path);
  if (cleanup) { try { cleanup(); } catch (e) { console.warn(e); } cleanup = null; }
  // fresh element per route so listeners from the previous view can't pile up
  const old = $("#view"), el = old.cloneNode(false); old.replaceWith(el);
  el.innerHTML = '<div class="spinner" style="margin:40px auto"></div>';
  try {
    const mod = await import(`./views/${r.view}.js`);
    if (location.hash.replace(/^#\/?/, "").split("?")[0] !== r.path) return; // navigated away while loading
    el.innerHTML = "";
    cleanup = (await mod.mount(el)) || null;
    el.focus({ preventScroll: true });
  } catch (e) {
    console.error(e);
    el.innerHTML = `<div class="card empty">No se pudo cargar esta sección. ${esc(errMsg(e))}</div>`;
  }
}

/* ---------- new-order alerts (beep, badge, title, desktop notification) ---------- */
let audioCtx = null;
document.addEventListener("pointerdown", () => { if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no audio */ } } else if (audioCtx.state === "suspended") audioCtx.resume(); }, { passive: true });
export function beep() {
  if (!audioCtx) return;
  [0, 0.18].forEach((t) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = 880; o.type = "square"; g.gain.value = 0.08;
    o.connect(g); g.connect(audioCtx.destination); o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.12);
  });
}
function updateTitle() { document.title = unseen ? `(${unseen}) Pedidos · BIGUER` : "BIGUER · Backoffice"; }
function listenNewOrders() {
  if ("Notification" in window && Notification.permission === "default") document.addEventListener("pointerdown", () => Notification.requestPermission(), { once: true });
  alertsChannel = sb.channel("bo-new-orders").on("postgres_changes", { event: "INSERT", schema: "public", table: "orders" }, (p) => {
    const o = p.new; if (S.staff.store_id && S.staff.role !== "owner" && S.staff.role !== "admin" && o.store_id !== S.staff.store_id) return;
    beep();
    const onOrders = location.hash.startsWith("#/pedidos");
    if (!onOrders || document.hidden) { unseen++; updateTitle(); renderNav(location.hash.replace(/^#\/?/, "").split("?")[0]); }
    if (document.hidden && "Notification" in window && Notification.permission === "granted") new Notification("Nuevo pedido BIGUER", { body: `${o.code} · ${storeName(o.store_id)}`, icon: "/assets/brand/icon-192.png" });
    if (!onOrders) toast(`Nuevo pedido ${o.code} · ${storeName(o.store_id)}`);
  }).subscribe();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && location.hash.startsWith("#/pedidos")) { unseen = 0; updateTitle(); } });
window.addEventListener("unhandledrejection", (e) => { toast(errMsg(e.reason), true); });

boot().catch((e) => { console.error(e); show("login"); $("#loginMsg").textContent = errMsg(e); });
