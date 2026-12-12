/* "86" board: mark items sold out per store. Blocks web and BigIA orders instantly. */
import { sb, S, esc, toast, errMsg, storeSelect, currentStore, rememberStore, myStores } from "../lib.js";

export async function mount(el) {
  el.innerHTML = `<div class="head"><h1>Agotados</h1><div class="tools">${storeSelect("storeSel", false)}</div></div>
    <p class="muted">Tocá un producto para marcarlo como <b>agotado</b> (rojo) o <b>disponible</b> (verde) en esta sucursal. Se aplica al instante en la web y en BigIA.</p><div id="g" class="grid"></div>`;
  const sel = el.querySelector("#storeSel"), g = el.querySelector("#g");
  if (!sel.value && myStores()[0]) sel.value = myStores()[0].id;
  let off = new Set();
  async function load() {
    const store = currentStore(sel) || sel.value;
    const { data, error } = await sb.from("store_item_availability").select("item_id, available").eq("store_id", store);
    if (error) { g.innerHTML = `<div class="card empty">${esc(errMsg(error))}</div>`; return; }
    off = new Set((data || []).filter((r) => !r.available).map((r) => r.item_id));
    const groups = { main: "Biguers", combo: "Combos", side: "Papas", drink: "Bebidas", extra: "Extras" };
    g.innerHTML = Object.entries(groups).map(([k, v]) => `<section><h2 style="margin:10px 0">${v}</h2><div class="avail">${S.menu.filter((m) => m.kind === k && m.active).map((m) => `<button data-id="${esc(m.id)}" aria-pressed="${!off.has(m.id)}">${esc(m.name)}<small>${off.has(m.id) ? "AGOTADO" : "Disponible"}</small></button>`).join("")}</div></section>`).join("");
  }
  sel.onchange = () => { rememberStore(sel.value); load(); };
  g.onclick = async (e) => {
    const b = e.target.closest("[data-id]"); if (!b) return;
    const store = currentStore(sel) || sel.value, id = b.dataset.id, available = off.has(id);
    b.disabled = true;
    const { data: u } = await sb.auth.getUser();
    // a burger's combo follows the burger
    const ids = [id].concat(S.menu.filter((m) => m.kind === "combo" && m.id === `${id}-combo`).map((m) => m.id));
    const { error } = await sb.from("store_item_availability").upsert(ids.map((item_id) => ({ store_id: store, item_id, available, updated_at: new Date().toISOString(), updated_by: u.user.id })));
    b.disabled = false;
    if (error) return toast(errMsg(error), true);
    toast(`${b.firstChild.textContent}: ${available ? "disponible" : "agotado"}`); load();
  };
  const ch = sb.channel(`bo-86-${Date.now()}`).on("postgres_changes", { event: "*", schema: "public", table: "store_item_availability" }, () => load()).subscribe();
  await load();
  return () => sb.removeChannel(ch);
}
