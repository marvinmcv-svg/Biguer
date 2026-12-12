/* My account: profile summary + change own password. */
import { sb, S, esc, toast, errMsg, ROLE, storeName } from "../lib.js";

export async function mount(el) {
  const s = S.staff;
  el.innerHTML = `<div class="head"><h1>Mi cuenta</h1></div><div class="two"><div class="card"><dl class="kv">
    <dt>Nombre</dt><dd>${esc(s.full_name)}</dd><dt>Correo</dt><dd>${esc(s.email || "")}</dd><dt>Rol</dt><dd>${esc(ROLE[s.role])}</dd><dt>Sucursal</dt><dd>${esc(storeName(s.store_id))}</dd></dl></div>
    <form class="card grid" id="f"><h2>Cambiar contraseña</h2><label>Nueva contraseña (mín. 8)<input name="a" type="password" minlength="8" autocomplete="new-password" required></label>
    <label>Repetila<input name="b" type="password" minlength="8" autocomplete="new-password" required></label><p class="form-msg" id="m"></p><button class="btn btn--primary">Guardar</button></form></div>`;
  el.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, m = el.querySelector("#m"); m.textContent = "";
    if (f.a.value.length < 8) { m.textContent = "Mínimo 8 caracteres."; return; }
    if (f.a.value !== f.b.value) { m.textContent = "Las contraseñas no coinciden."; return; }
    const { error } = await sb.auth.updateUser({ password: f.a.value });
    if (error) { m.textContent = errMsg(error); return; }
    f.reset(); toast("Contraseña actualizada");
  };
}
