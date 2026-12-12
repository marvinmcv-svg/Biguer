/* Audit log (owner/admin): who changed what, with a readable before → after diff. */
import { sb, S, esc, dateTime, errMsg, ROLE } from "../lib.js";

const ENT = { stores: "Sucursal", menu_items: "Menú", store_item_availability: "Agotados", staff: "Equipo", orders: "Pedido" };
const ACT = { insert: "creó", update: "cambió", delete: "borró" };
const SKIP = new Set(["updated_at", "created_at"]);
const show = (v) => (v === null || v === undefined ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

export async function mount(el) {
  el.innerHTML = `<div class="head"><h1>Auditoría</h1><div class="tools">
    <select id="ent" aria-label="Qué"><option value="">Todo</option>${Object.entries(ENT).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
    <select id="who" aria-label="Quién"><option value="">Cualquier persona</option></select>
    <input type="date" id="day" aria-label="Día"></div></div><div class="table-wrap" id="t"></div>`;
  const $ = (s) => el.querySelector(s);
  const { data: staff } = await sb.from("staff").select("user_id, full_name, role");
  const name = (id) => { const s = (staff || []).find((x) => x.user_id === id); return s ? `${s.full_name} (${ROLE[s.role]})` : id ? "Usuario borrado" : "Web / BigIA"; };
  $("#who").insertAdjacentHTML("beforeend", (staff || []).map((s) => `<option value="${s.user_id}">${esc(s.full_name)}</option>`).join(""));
  async function load() {
    let q = sb.from("audit_log").select("*").order("created_at", { ascending: false }).limit(300);
    if ($("#ent").value) q = q.eq("entity", $("#ent").value);
    if ($("#who").value) q = q.eq("actor", $("#who").value);
    if ($("#day").value) q = q.gte("created_at", `${$("#day").value}T00:00:00-04:00`).lt("created_at", `${$("#day").value}T23:59:59-04:00`);
    const { data, error } = await q;
    if (error) { $("#t").innerHTML = `<div class="card empty">${esc(errMsg(error))}</div>`; return; }
    $("#t").innerHTML = data.length ? `<table><thead><tr><th>Cuándo</th><th>Quién</th><th>Qué</th><th>Cambio</th></tr></thead><tbody>${data.map((a) => `<tr><td class="num">${dateTime(a.created_at)}</td><td>${esc(name(a.actor))}</td><td>${ACT[a.action] || a.action} ${ENT[a.entity] || a.entity} <span class="muted small">${esc(a.data && a.data.code ? a.data.code : a.entity_id || "")}</span></td><td class="diff small">${diff(a)}</td></tr>`).join("")}</tbody></table>` : '<div class="card empty">Sin cambios con ese filtro.</div>';
  }
  function diff(a) {
    const d = a.data || {};
    if (a.action !== "update") return esc(Object.entries(d).filter(([k]) => !SKIP.has(k)).slice(0, 6).map(([k, v]) => `${k}: ${show(v)}`).join(" · "));
    const b = d.before || {}, n = d.after || {};
    return Object.keys(n).filter((k) => !SKIP.has(k) && show(b[k]) !== show(n[k])).map((k) => `<div><b>${esc(k)}</b>: <del>${esc(show(b[k]))}</del> → <ins>${esc(show(n[k]))}</ins></div>`).join("") || '<span class="muted">sin cambios visibles</span>';
  }
  ["#ent", "#who", "#day"].forEach((s) => $(s).onchange = load);
  await load();
}
