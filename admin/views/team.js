/* Team (owner/admin): staff list, create users, change role/store/active, reset password. */
import { sb, S, esc, toast, errMsg, modal, ROLE, storeName } from "../lib.js";

export async function mount(el) {
  const owner = S.staff.role === "owner";
  const roles = Object.keys(ROLE).filter((r) => owner || r !== "owner");
  const storeOpts = (sel) => `<option value="">Todas (solo dueño/admin)</option>${S.stores.map((s) => `<option value="${s.id}"${sel === s.id ? " selected" : ""}>${esc(s.name)}</option>`).join("")}`;
  async function load() {
    const { data, error } = await sb.from("staff").select("*").order("created_at");
    if (error) { el.innerHTML = `<div class="card empty">${esc(errMsg(error))}</div>`; return; }
    el.innerHTML = `<div class="head"><h1>Equipo</h1><button class="btn btn--accent" id="add">➕ Agregar persona</button></div>
      <div class="table-wrap"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Sucursal</th><th>Activo</th><th></th></tr></thead><tbody>${data.map((s) => `<tr data-id="${s.user_id}">
        <td>${esc(s.full_name)}${s.user_id === S.staff.user_id ? " <span class='pill'>vos</span>" : ""}</td><td>${esc(s.email || "")}</td>
        <td>${s.role === "owner" && !owner ? ROLE.owner : `<select name="role" aria-label="Rol">${roles.map((r) => `<option value="${r}"${s.role === r ? " selected" : ""}>${ROLE[r]}</option>`).join("")}</select>`}</td>
        <td><select name="store" aria-label="Sucursal">${storeOpts(s.store_id)}</select></td>
        <td><input type="checkbox" name="active"${s.active ? " checked" : ""} aria-label="Activo"></td>
        <td style="white-space:nowrap"><button class="btn btn--sm btn--primary" data-save>Guardar</button> <button class="btn btn--sm" data-pw>Contraseña</button></td></tr>`).join("")}</tbody></table></div>
      <p class="muted small">Cocina solo mueve pedidos hasta “Listo”. Repartidor solo “En camino” y “Entregado”. Caja no puede cancelar pedidos que ya están en cocina.</p>`;
    el.querySelector("#add").onclick = add;
    el.querySelector("tbody").onclick = async (e) => {
      const tr = e.target.closest("tr"); if (!tr) return; const s = data.find((x) => x.user_id === tr.dataset.id);
      if (e.target.closest("[data-save]")) {
        const role = tr.querySelector("[name=role]") ? tr.querySelector("[name=role]").value : s.role;
        const { error } = await sb.rpc("admin_update_staff", { p_user: s.user_id, p_role: role, p_store: tr.querySelector("[name=store]").value || null, p_active: tr.querySelector("[name=active]").checked });
        if (error) toast(/staff_store_required/.test(error.message) ? "Ese rol necesita una sucursal." : errMsg(error), true); else { toast("Guardado"); load(); }
      }
      if (e.target.closest("[data-pw]")) {
        const m = modal(`<h2>Nueva contraseña</h2><p>${esc(s.full_name)}</p><form class="grid"><label>Contraseña (mín. 8)<input name="pw" type="text" minlength="8" required autocomplete="new-password"></label><button class="btn btn--primary">Cambiar</button></form>`);
        m.el.querySelector("form").onsubmit = async (ev) => { ev.preventDefault(); const { error } = await sb.rpc("admin_set_password", { p_user: s.user_id, p_password: ev.target.pw.value }); if (error) toast(errMsg(error), true); else { toast("Contraseña cambiada. Pasásela en persona."); m.close(); } };
      }
    };
  }
  function add() {
    const m = modal(`<h2>Agregar persona</h2><form class="grid">
      <label>Nombre completo<input name="name" required></label><label>Correo<input name="email" type="email" required></label>
      <label>Contraseña temporal (mín. 8)<input name="pw" type="text" minlength="8" required autocomplete="new-password"></label>
      <label>Teléfono<input name="phone" inputmode="tel"></label>
      <label>Rol<select name="role">${roles.map((r) => `<option value="${r}"${r === "cashier" ? " selected" : ""}>${ROLE[r]}</option>`).join("")}</select></label>
      <label>Sucursal<select name="store">${storeOpts(S.storeFilter)}</select></label>
      <p class="form-msg" data-msg></p><button class="btn btn--primary">Crear usuario</button></form>`);
    m.el.querySelector("form").onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      const { error } = await sb.rpc("admin_create_staff", { p_email: f.email.value, p_password: f.pw.value, p_full_name: f.name.value, p_role: f.role.value, p_store: f.store.value || null, p_phone: f.phone.value || null });
      if (error) { m.el.querySelector("[data-msg]").textContent = /staff_store_required/.test(error.message) ? "Ese rol necesita una sucursal." : errMsg(error); return; }
      toast(`${f.name.value} ya puede entrar en /admin`); m.close(); load();
    };
  }
  await load();
}
