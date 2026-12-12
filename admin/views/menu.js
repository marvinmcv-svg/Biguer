/* Menu editor (owner/admin): name, description, price, active, meat-free. */
import { sb, S, esc, money, toast, errMsg } from "../lib.js";

export async function mount(el) {
  el.innerHTML = `<div class="head"><h1>Menú</h1><input id="q" type="search" placeholder="Buscar" aria-label="Buscar"></div>
    <div class="card" style="background:var(--cream);margin-bottom:14px"><b>Importante:</b> el sitio muestra los precios de <code>js/data.js</code> y la base cobra los de acá. Si cambiás un precio, actualizá también <code>data.js</code> (o regenerá el seed). Ver README → “Precios sincronizados”.</div>
    <div class="table-wrap" id="t"></div>`;
  const t = el.querySelector("#t"), q = el.querySelector("#q");
  function draw() {
    const term = q.value.trim().toLowerCase();
    const list = S.menu.filter((m) => !term || m.name.toLowerCase().includes(term));
    t.innerHTML = `<table><thead><tr><th>Producto</th><th>Tipo</th><th>Precio</th><th>Activo</th><th>Sin carne</th><th></th></tr></thead><tbody>${list.map((m) => `<tr data-id="${esc(m.id)}">
      <td><input name="name" value="${esc(m.name)}" aria-label="Nombre"><textarea name="description" aria-label="Descripción" style="margin-top:4px;min-height:44px">${esc(m.description || "")}</textarea></td>
      <td class="small">${esc(m.kind)}<br><span class="muted">${esc(m.id)}</span></td>
      <td><input name="price" type="number" min="0" step="0.5" value="${m.price}" style="width:90px" aria-label="Precio"></td>
      <td><input type="checkbox" name="active"${m.active ? " checked" : ""} aria-label="Activo"></td>
      <td><input type="checkbox" name="veg"${m.veg ? " checked" : ""} aria-label="Sin carne"></td>
      <td><button class="btn btn--sm btn--primary" data-save>Guardar</button></td></tr>`).join("")}</tbody></table>`;
  }
  q.oninput = draw;
  t.onclick = async (e) => {
    const b = e.target.closest("[data-save]"); if (!b) return;
    const tr = b.closest("tr"), id = tr.dataset.id, m = S.menu.find((x) => x.id === id);
    const patch = { name: tr.querySelector("[name=name]").value.trim(), description: tr.querySelector("[name=description]").value.trim() || null,
      price: +tr.querySelector("[name=price]").value, active: tr.querySelector("[name=active]").checked, veg: tr.querySelector("[name=veg]").checked };
    if (!patch.name || !(patch.price >= 0)) return toast("Nombre y precio son obligatorios.", true);
    const { error } = await sb.from("menu_items").update(patch).eq("id", id);
    if (error) return toast(errMsg(error), true);
    const priceChanged = +m.price !== patch.price; Object.assign(m, patch);
    toast(priceChanged ? `Guardado. Precio ahora ${money(patch.price)}: recordá actualizar data.js.` : "Guardado");
  };
  draw();
}
