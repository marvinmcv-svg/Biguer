/* Branches: hours, pause with auto-resume, pickup/delivery toggles, prep minutes, fee, WhatsApp, address. */
import { sb, S, esc, toast, errMsg, myStores, isAdmin, storeState, dateTime } from "../lib.js";

const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export async function mount(el) {
  async function load() {
    const { data, error } = await sb.from("stores").select("*").order("sort");
    if (error) { el.innerHTML = `<div class="card empty">${esc(errMsg(error))}</div>`; return; }
    S.stores = data;
    const list = isAdmin() ? data : data.filter((s) => myStores().some((m) => m.id === s.id));
    el.innerHTML = `<div class="head"><h1>Sucursales</h1></div><div class="grid">${list.map(card).join("")}</div>`;
    list.forEach(wire);
  }
  function card(s) {
    const st = storeState(s);
    return `<section class="card grid" data-s="${esc(s.id)}">
      <div class="head" style="margin:0"><h2>${esc(s.name)}</h2><span class="pill ${st.cls}">${st.label}</span></div>
      <div class="grid" style="background:${s.is_paused ? "#fde2e2" : "#f6eed8"};padding:12px;border-radius:14px">
        ${s.is_paused ? `<p><b>Pedidos pausados</b>${s.pause_reason ? ` · ${esc(s.pause_reason)}` : ""}${s.paused_until ? ` · vuelve sola ${dateTime(s.paused_until)}` : " · hasta que la reanudes"}</p><button class="btn btn--primary" data-resume>Reanudar pedidos</button>`
        : `<p><b>Pausar pedidos web y BigIA</b> (la cocina está saturada, se cortó el gas…)</p><input data-reason placeholder="Motivo (opcional)"><div style="display:flex;gap:6px;flex-wrap:wrap">${[[15, "15 min"], [30, "30 min"], [60, "1 hora"], [0, "Hasta que la reanude"]].map(([m, l]) => `<button class="btn btn--danger btn--sm" data-pause="${m}">${l}</button>`).join("")}</div>`}
      </div>
      <form class="grid" data-f>
        <div class="form-grid">
          <label class="check"><input type="checkbox" name="accepts_pickup"${s.accepts_pickup ? " checked" : ""}> Acepta para recoger</label>
          <label class="check"><input type="checkbox" name="accepts_delivery"${s.accepts_delivery ? " checked" : ""}> Acepta delivery</label>
          <label>Minutos de preparación<input name="prep_minutes" type="number" min="1" max="180" value="${s.prep_minutes}"></label>
          <label>Costo de envío (Bs, vacío = se cotiza)<input name="delivery_fee" type="number" min="0" step="1" value="${s.delivery_fee ?? ""}"></label>
          <label>WhatsApp<input name="whatsapp" value="${esc(s.whatsapp)}" inputmode="tel"></label>
        </div>
        <label>Dirección<input name="address" value="${esc(s.address)}"></label>
        <fieldset style="border:1.5px solid var(--line);border-radius:14px;padding:10px"><legend class="small"><b>Horario</b> (vacío = cerrado)</legend>
          <div class="form-grid">${DAYS.map((d, i) => { const h = (s.hours || {})[i]; return `<div><span class="small"><b>${d}</b></span><div style="display:flex;gap:4px"><input type="time" name="o${i}" value="${h ? h[0] : ""}" aria-label="${d} abre"><input type="time" name="c${i}" value="${h ? h[1] : ""}" aria-label="${d} cierra"></div></div>`; }).join("")}</div>
        </fieldset>
        <p class="small muted">Si cambiás el horario o el WhatsApp, avisá para actualizar también el sitio (js/data.js).</p>
        <button class="btn btn--primary" type="submit">Guardar cambios</button>
      </form></section>`;
  }
  function wire(s) {
    const box = el.querySelector(`[data-s="${CSS.escape(s.id)}"]`);
    const save = async (patch, ok) => { const { error } = await sb.from("stores").update(patch).eq("id", s.id); if (error) toast(errMsg(error), true); else { toast(ok); load(); } };
    box.querySelectorAll("[data-pause]").forEach((b) => b.onclick = () => {
      const m = +b.dataset.pause;
      save({ is_paused: true, pause_reason: box.querySelector("[data-reason]").value.trim() || null, paused_until: m ? new Date(Date.now() + m * 60000).toISOString() : null }, `${s.name}: pedidos pausados`);
    });
    const r = box.querySelector("[data-resume]"); if (r) r.onclick = () => save({ is_paused: false, pause_reason: null, paused_until: null }, `${s.name}: pedidos reanudados`);
    box.querySelector("[data-f]").onsubmit = (e) => {
      e.preventDefault(); const f = e.target, hours = {};
      for (let i = 0; i < 7; i++) if (f[`o${i}`].value && f[`c${i}`].value) hours[i] = [f[`o${i}`].value, f[`c${i}`].value];
      save({ accepts_pickup: f.accepts_pickup.checked, accepts_delivery: f.accepts_delivery.checked, prep_minutes: +f.prep_minutes.value || 20,
        delivery_fee: f.delivery_fee.value === "" ? null : +f.delivery_fee.value, whatsapp: f.whatsapp.value.replace(/\D/g, ""), address: f.address.value.trim(), hours }, "Sucursal guardada");
    };
  }
  await load();
}
