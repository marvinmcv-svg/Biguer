/* BIGUER site — rendering, carousel, cart, WhatsApp funnel, live hours, BigIA chat + voice. */
(function () {
  "use strict";
  const B = window.BIGUER, CFG = window.BIGUER_CONFIG || {};
  const CAT = B.catalog();
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = B.money;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const sstore = { get(k, d) { try { return JSON.parse(sessionStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const waLink = (num, text) => `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
  const branchById = (id) => B.branches.find((b) => b.id === id);
  const imgOf = (it) => (it && it.img ? `/assets/img/${it.img}-sm.webp` : null);

  /* ================= toast ================= */
  let toastT;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2600); }

  /* ================= ticker ================= */
  const burgerIco = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10a8 6 0 0 1 16 0zM3 13h18M4 16h16a0 0 0 0 1 0 0 3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  function renderTicker() {
    const items = [
      `Convertí tu Biguer en <b>combo por Bs 20</b> · papas + bebida`,
      `<b>Nueva sucursal</b> en la San Aurelio, entre 2do y 3er anillo`,
      `Biguers <b>desde Bs 39</b> · Simple o Doble`,
      `Pedí por <b>WhatsApp en 4 pasos</b> o con <b>BigIA ✦</b>`,
      `Martes a domingo <b>desde las 18:00</b>`,
    ];
    const html = items.map((t) => `<span class="ticker__item">${t}${burgerIco}</span>`).join("");
    $("#ticker").innerHTML = html + html;
  }

  /* ================= hours / status ================= */
  function openCount() { return B.branches.filter((b) => B.branchStatus(b).open).length; }
  function nextOpenLabel() {
    const sts = B.branches.map((b) => B.branchStatus(b));
    const today = sts.find((s) => s.today);
    if (today) return `Abrimos hoy a las ${today.opensAt}`;
    return sts[0].label;
  }
  function renderStatus() {
    const n = openCount(), N = B.branches.length;
    const os = $("#openStat");
    os.querySelector("span").innerHTML = n ? `${n} de ${N} abiertas` : "Cerrado ahora";
    os.querySelector(".dot").classList.toggle("off", !n);
    const st = $("#obStatus");
    st.querySelector("span").innerHTML = n ? `<b>${n} de ${N}</b> sucursales abiertas ahora` : esc(nextOpenLabel());
    st.querySelector(".dot").classList.toggle("off", !n);
    const now = B.nowLocal();
    $("#heroOpen").innerHTML = `<i class="dot${n ? "" : " off"}"></i><span>${n ? `${n} de ${N} abiertas ahora` : esc(nextOpenLabel())}</span>`;
    $("#heroClock").textContent = `${now.hhmm} · Ma–Do 18:00`;
    const dayName = B.DAYS[now.day].replace(/^./, (c) => c.toUpperCase());
    $("#clock").innerHTML = `<i class="dot${n ? "" : " off"}"></i><span><b>Hoy ${esc(dayName)}:</b> ${n ? `${n} de ${N} abiertas ahora · ${now.hhmm} en Santa Cruz` : esc(nextOpenLabel())}</span>`;
    renderBranches();
    fillBranchSelects();
  }
  const SHORT = ["DO", "LU", "MA", "MI", "JU", "VI", "SÁ"];
  function renderBranches() {
    const now = B.nowLocal();
    const order = [1, 2, 3, 4, 5, 6, 0];
    $("#branchGrid").innerHTML = B.branches.map((b, i) => {
      const s = B.branchStatus(b);
      const label = s.open ? (s.closingSoon ? `Cierra pronto · ${s.closesAt}` : `Abierta hasta ${s.closesAt}`) : s.label;
      const hrs = order.map((d) => `<li class="${d === now.day ? "today" : ""}${b.hours[d] ? "" : " off"}"><b>${SHORT[d]}</b><span>${b.hours[d] ? b.hours[d].map((h) => h.replace(":00", "")).join("–") : "—"}</span></li>`).join("");
      return `<article class="bcard" data-b="${b.id}">
        <div class="bcard__map" aria-hidden="true"><span class="bcard__pin" style="left:${i ? 64 : 18}%"></span><span class="bcard__since">${esc(b.since)}</span></div>
        <div class="bcard__info">
          <div class="bcard__h"><h3>${esc(b.name)}</h3><span class="status${s.open ? "" : " off"}"><i class="dot${s.open ? (s.closingSoon ? " warn" : "") : " off"}"></i>${esc(label)}</span></div>
          <p>${esc(b.address)}${b.plus ? `<br><small>${esc(b.plus)}</small>` : ""}</p>
          <div class="bcard__a">
            <a class="btn btn--outline btn--sm" href="${esc(b.maps)}" target="_blank" rel="noopener">Cómo llegar ↗</a>
            <a class="btn btn--wa btn--sm" href="${waLink(b.whatsapp, "¡Hola BIGUER! ")}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(b.name)}">WhatsApp</a>
            <button class="btn btn--dark btn--sm" type="button" data-pick-branch="${b.id}">Pedir acá →</button>
          </div>
          <ul class="hours" aria-label="Horarios de ${esc(b.name)}">${hrs}</ul>
        </div></article>`;
    }).join("");
  }
  document.addEventListener("click", (e) => {
    const pb = e.target.closest("[data-pick-branch]"); if (pb) startFunnel("pickup", pb.dataset.pickBranch, 2);
  });
  function branchOptions(includeCenter) {
    return B.branches.map((b) => { const s = B.branchStatus(b); return `<option value="${b.id}">${esc(b.name)} · ${s.open ? "Abierta" : "Cerrada"}</option>`; }).join("")
      + (includeCenter ? `<option value="general">Consultas generales</option>` : "");
  }
  function fillBranchSelects() {
    const ob = $("#obBranch"), fb = $("#fBranch");
    const v1 = ob.value, v2 = fb.value;
    ob.innerHTML = branchOptions(false); fb.innerHTML = branchOptions(F.intent === "question");
    if (v1) ob.value = v1; if (v2) fb.value = v2;
  }

  /* ================= hero: smash showroom (one Biguer at a time) ================= */
  // Colour pairs are design choices (brand palette), not facts.
  const TONES = {
    "cheese-bacon": ["#F79837", "#2B1A10", "#FCF4C4"], tommy: ["#2B1A10", "#F79837", "#FFC94D"], crispy: ["#FFC94D", "#2B1A10", "#F79837"],
    suiza: ["#FCF4C4", "#7A2E12", "#FFC94D"], premium: ["#7A2E12", "#FFC94D", "#FCF4C4"], "fried-onion": ["#B4540A", "#FCF4C4", "#FFC94D"],
    "big-pina": ["#FFC94D", "#7A2E12", "#FCF4C4"], "clasica-kids": ["#FCF4C4", "#2B1A10", "#F79837"],
  };
  const hero = $(".hero"), heroItems = B.menu[0].items, dots = $("#dots"), fig = $("#heroFig");
  let cur = 0, timer = null, paused = false;
  heroItems.forEach((it, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-label", it.name); b.setAttribute("aria-selected", i === 0);
    b.innerHTML = `<img src="/assets/img/${it.img}-sm.webp" alt="" width="62" height="46" loading="lazy">`;
    b.addEventListener("click", () => { go(i); restart(); });
    dots.appendChild(b);
  });
  heroItems.forEach((it) => { const im = new Image(); im.decoding = "async"; if (it !== heroItems[0]) setTimeout(() => { im.src = `/assets/img/${it.img}.webp`; }, 1800); });
  function go(i, first) {
    cur = (i + heroItems.length) % heroItems.length;
    const it = heroItems[cur], t = TONES[it.id] || TONES["cheese-bacon"];
    hero.style.setProperty("--bg", t[0]); hero.style.setProperty("--ink", t[1]); hero.style.setProperty("--acc", t[2]);
    const img = $("#heroImg");
    img.src = `/assets/img/${it.img}.webp`; img.alt = `Biguer ${it.name}`;
    $("#heroN").textContent = `${String(cur + 1).padStart(2, "0")} / ${String(heroItems.length).padStart(2, "0")}`;
    $("#heroName").textContent = it.name;
    $("#heroTag").textContent = it.tagline || "";
    renderHeroSize();
    $$("button", dots).forEach((d, j) => d.setAttribute("aria-selected", j === cur));
    const th = $$("button", dots)[cur]; if (!first && th && dots.scrollWidth > dots.clientWidth) dots.scrollTo({ left: th.offsetLeft - dots.clientWidth / 2 + th.offsetWidth / 2, behavior: reduced ? "auto" : "smooth" });
    if (!first && !reduced) { fig.classList.remove("smash"); void fig.offsetWidth; fig.classList.add("smash"); }
    document.querySelector('meta[name="theme-color"]').setAttribute("content", t[0]);
  }
  // Simple / Doble switch next to the hero price. The choice carries over between slides.
  let heroSize = "s";
  function renderHeroSize() {
    const it = heroItems[cur], sz = it.d == null ? "s" : heroSize;
    $("#heroPrice").textContent = it[sz];
    $$("#heroSz button").forEach((b) => b.setAttribute("aria-checked", b.dataset.hsz === sz));
    const dbl = $('#heroSz [data-hsz="d"]'); dbl.disabled = it.d == null;
    $("#heroDbl").textContent = it.d == null ? "—" : `+${it.d - it.s}`;
    dbl.setAttribute("aria-label", it.d == null ? "Doble no disponible" : `Doble, Bs ${it.d}`);
    $("#heroAdd").dataset.add = `${it.id}-${sz}`;
    $("#heroAdd").setAttribute("aria-label", `Agregar ${CAT[`${it.id}-${sz}`].name} al pedido`);
  }
  $("#heroSz").addEventListener("click", (e) => { const b = e.target.closest("[data-hsz]"); if (!b || b.disabled) return; heroSize = b.dataset.hsz; renderHeroSize(); });
  function restart() { clearInterval(timer); if (!reduced && !paused) timer = setInterval(() => { if (!document.hidden && hero.getBoundingClientRect().bottom > 0) go(cur + 1); }, 5200); }
  $("#prevSlide").addEventListener("click", () => { go(cur - 1); restart(); });
  $("#nextSlide").addEventListener("click", () => { go(cur + 1); restart(); });
  const stage = $(".hero__stage");
  stage.addEventListener("mouseenter", () => { paused = true; clearInterval(timer); });
  stage.addEventListener("mouseleave", () => { paused = false; restart(); });
  stage.addEventListener("focusin", () => { paused = true; clearInterval(timer); });
  stage.addEventListener("focusout", () => { paused = false; restart(); });
  dots.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") { go(cur + 1); $$("button", dots)[cur].focus(); } if (e.key === "ArrowLeft") { go(cur - 1); $$("button", dots)[cur].focus(); } });
  let tx = null;
  fig.addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; }, { passive: true });
  fig.addEventListener("touchend", (e) => { if (tx == null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 40) { go(cur + (dx < 0 ? 1 : -1)); restart(); } tx = null; });
  go(0, true); restart();

  /* fit a single line of giant type edge to edge (hero "BIGUERS", footer "BIGUER") */
  function fit(el, maxPx) {
    if (!el) return;
    const box = el.parentElement.clientWidth - (el.dataset.pad ? +el.dataset.pad : 0);
    el.style.fontSize = "100px";
    const w = el.scrollWidth || 1;
    const px = Math.min(maxPx || 9999, Math.floor(100 * box / w * .995));
    el.style.fontSize = px + "px";
    if (el.id === "heroGiant") hero.style.setProperty("--gs", px + "px");
  }
  function fitAll() { fit($("#heroGiant"), Math.max(120, Math.min(420, innerHeight * .44))); fit($(".ftr__giant")); }
  fitAll();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAll);
  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(fitAll, 120); });

  /* ================= header ================= */
  const hdr = $("#hdr");
  let lastY = scrollY;
  function onScroll() {
    const y = scrollY;
    hdr.classList.toggle("is-solid", y > 30);
    hdr.classList.toggle("is-hidden", y > 600 && y > lastY + 4 && mnav.hidden && !Object.keys(cart).length);
    if (y < lastY - 4 || y < 600) hdr.classList.remove("is-hidden");
    lastY = y;
  }
  addEventListener("scroll", onScroll, { passive: true });
  const mnav = $("#mnav"), navBtn = $("#navOpen");
  navBtn.addEventListener("click", () => { const open = mnav.hidden; mnav.hidden = !open; navBtn.setAttribute("aria-expanded", open); document.body.style.overflow = open ? "hidden" : ""; });
  onScroll();
  mnav.addEventListener("click", (e) => { if (e.target.closest("a,button")) { mnav.hidden = true; navBtn.setAttribute("aria-expanded", "false"); document.body.style.overflow = ""; } });

  /* ================= manifesto + stats ================= */
  (function manifesto() {
    const el = $("[data-words]");
    el.innerHTML = el.textContent.split(" ").map((w) => `<span class="w">${esc(w)}</span>`).join(" ");
    const ws = $$(".w", el);
    function upd() {
      const r = el.getBoundingClientRect(), vh = innerHeight;
      const p = Math.min(1, Math.max(0, (vh * .85 - r.top) / (vh * .6)));
      const n = Math.round(p * ws.length);
      ws.forEach((w, i) => w.classList.toggle("on", reduced || i < n));
    }
    addEventListener("scroll", upd, { passive: true }); upd();
    $("#stats").innerHTML = B.stats.map((s) => `<li><b data-count="${s.n}">${reduced ? s.n : 0}</b><span>${esc(s.unit)}</span><small>${esc(s.label)}</small></li>`).join("");
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return; io.unobserve(e.target);
      const end = +e.target.dataset.count, t0 = performance.now();
      const tick = (t) => { const k = Math.min(1, (t - t0) / 1400); e.target.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
      if (!reduced) requestAnimationFrame(tick);
    }), { threshold: .5 });
    $$("[data-count]").forEach((x) => io.observe(x));
  })();

  /* ================= menu ================= */
  let size = "s";
  const cardSize = {};   // per-card Simple/Doble; the section switch resets them all
  const items = B.menu[0].items;
  $("#mnCount").textContent = items.length;
  function renderMenu() {
    const grid = $("#menuGrid");
    const combos = {}; $$(".card", grid).forEach((c) => { combos[c.dataset.id] = $("input", c) && $("input", c).checked; });
    grid.innerHTML = items.map((it) => {
      const want = cardSize[it.id] || size, sz = it[want] == null ? "s" : want;
      const price = it[sz];
      const id = `${it.id}-${sz}${combos[it.id] ? "-combo" : ""}`;
      const tag = it.star ? `<span class="card__tag">★ La más pedida</span>` : it.kids ? `<span class="card__tag card__tag--kids">Kids · solo Simple</span>` : "";
      const tone = (TONES[it.id] || [])[0] || "#F79837";
      const tint = tone === "#2B1A10" || tone === "#7A2E12" || tone === "#B4540A" ? "#F7B26A" : tone === "#FCF4C4" ? "#FFE08A" : tone;
      return `<article class="card" data-id="${it.id}" style="--tint:${tint}">
        ${tag}
        <button class="card__ph" type="button" data-custom="${it.id}" aria-label="Personalizar ${esc(it.name)}: extras y acompañamientos"><img src="/assets/img/${it.img}-sm.webp" alt="" loading="lazy" width="520" height="400"></button>
        <h3>${esc(it.name)}</h3>
        <span class="card__tl">${esc(it.tagline || "")}</span>
        <p>${esc(it.desc)}</p>
        ${it.d == null ? `<span class="card__sz card__sz--one">Solo Simple</span>` : `<span class="card__sz" role="radiogroup" aria-label="Tamaño de ${esc(it.name)}">
          <button type="button" role="radio" aria-checked="${sz === "s"}" data-csz="s" data-cid="${it.id}">Simple</button><button type="button" role="radio" aria-checked="${sz === "d"}" data-csz="d" data-cid="${it.id}">Doble +${it.d - it.s}</button></span>`}
        <label class="card__combo"><input type="checkbox" ${combos[it.id] ? "checked" : ""}> <span>Combo +Bs 20</span></label>
        <div class="card__f"><span class="price"><small>Bs</small>${price + (combos[it.id] ? B.comboUpgrade.price : 0)}</span>
          <button class="plus" data-add="${id}" aria-label="Agregar ${esc(CAT[id].name)}">+</button></div>
      </article>`;
    }).join("");
    $$(".card__combo input", grid).forEach((inp) => inp.addEventListener("change", renderMenu));
  }
  $("#menuGrid").addEventListener("click", (e) => { const b = e.target.closest("[data-csz]"); if (!b) return; cardSize[b.dataset.cid] = b.dataset.csz; renderMenu(); const f = $(`.card[data-id="${b.dataset.cid}"] [data-csz="${b.dataset.csz}"]`); if (f) f.focus(); });
  $$("#sizeSeg button").forEach((b) => b.addEventListener("click", () => {
    size = b.dataset.size; Object.keys(cardSize).forEach((k) => delete cardSize[k]); $$("#sizeSeg button").forEach((x) => x.setAttribute("aria-checked", x === b)); renderMenu();
  }));
  renderMenu();
  const row = (d) => `<li><button type="button" data-add="${d.id}" aria-label="Agregar ${esc(d.name)}, Bs ${d.price}"><span class="nm">${esc(d.name)}</span><span class="pr">Bs ${d.price}</span><span class="add" aria-hidden="true">+</span></button></li>`;
  $("#sideList").innerHTML = B.sides.map(row).join("") + B.sides.map((d) => `<li class="board__desc">${esc(d.desc)}</li>`).join("");
  $("#drinkChips").innerHTML = B.drinks.map(row).join("");
  $("#extraChips").innerHTML = B.extras.map(row).join("");

  /* ================= cart ================= */
  let cart = store.get("biguer_cart", {});
  Object.keys(cart).forEach((k) => { if (!CAT[k]) delete cart[k]; });
  const cartCount = () => Object.values(cart).reduce((a, b) => a + b, 0);
  const cartTotal = () => Object.entries(cart).reduce((a, [k, q]) => a + (CAT[k] ? CAT[k].price * q : 0), 0);
  // Drink picked for each combo in the cart (combo key → list of drink names, one per unit).
  let comboDrinks = store.get("biguer_combo_drinks", {});
  function setCart(next, silent) {
    cart = {}; Object.entries(next || {}).forEach(([k, q]) => { if (CAT[k] && q > 0) cart[k] = Math.min(50, q | 0); });
    Object.keys(comboDrinks).forEach((k) => { if (!cart[k] || !Array.isArray(comboDrinks[k])) delete comboDrinks[k]; else comboDrinks[k] = comboDrinks[k].slice(0, cart[k]); });
    store.set("biguer_cart", cart); store.set("biguer_combo_drinks", comboDrinks); renderCart(); if (!silent) bump();
  }
  function drinksOf(k) {
    const l = comboDrinks[k]; if (!l || !l.length) return "";
    const n = {}; l.forEach((d) => { n[d] = (n[d] || 0) + 1; });
    return Object.entries(n).map(([d, c]) => (c > 1 ? `${c}× ${d}` : d)).join(", ");
  }
  function lineName(k) { return CAT[k].name + (drinksOf(k) ? ` (bebida: ${drinksOf(k)})` : ""); }
  function addMany(map, label) {
    const n = Object.assign({}, cart); let c = 0;
    Object.entries(map).forEach(([k, q]) => { if (CAT[k] && q > 0) { n[k] = (n[k] || 0) + q; c += q; } });
    if (!c) return; setCart(n); toast(`✓ ${label || `${c} ítems`} en tu pedido`);
  }
  function add(id, q = 1) {
    if (!CAT[id]) return;
    const n = Object.assign({}, cart); n[id] = (n[id] || 0) + q; setCart(n);
    toast(`✓ ${CAT[id].name} en tu pedido`);
  }
  function bump() { const b = $("#cartCount"); b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }
  function lineHTML(k, q, compact) {
    const it = CAT[k], im = imgOf(it);
    return `<div class="line">${im ? `<img src="${im}" alt="" width="64" height="48">` : `<span class="ph">${esc(it.name[0])}</span>`}
      <div><b>${esc(it.name)}</b><small>${money(it.price)} c/u${drinksOf(k) ? ` · ${esc(drinksOf(k))}` : ""}</small>${dblKey(k) ? `<button type="button" class="line__up" data-dbl="${k}">Hacela doble +${money(CAT[dblKey(k)].price - it.price)}</button>` : ""}</div>
      <div class="qty"><button type="button" data-dec="${k}" aria-label="Quitar uno">−</button><span>${q}</span><button type="button" data-inc="${k}" aria-label="Agregar uno">+</button></div></div>`;
  }
  // The Doble version of a Simple line (cheese-bacon-s → cheese-bacon-d, also for combos), if it exists.
  function dblKey(k) { const d = k.replace(/-s(-combo)?$/, "-d$1"); return d !== k && CAT[d] ? d : null; }
  function makeDouble(k) {
    const d = dblKey(k); if (!d || !cart[k]) return;
    const n = Object.assign({}, cart); n[k]--; n[d] = (n[d] || 0) + 1;
    if (comboDrinks[k] && comboDrinks[k].length) { const dr = comboDrinks[k].pop(); comboDrinks[d] = (comboDrinks[d] || []).slice(0, cart[d] || 0).concat(dr); }
    setCart(n, true); toast(`✓ Ahora es ${CAT[d].name}`);
  }
  function renderCart() {
    const n = cartCount(), tot = cartTotal();
    const badge = $("#cartCount"); badge.textContent = n; badge.hidden = !n;
    $("#mbarCount").textContent = n; $("#mbarTot").textContent = n ? `${money(tot)} · ver pedido` : "Tu pedido";
    $("#cartTotal").textContent = money(tot);
    $("#cartBody").innerHTML = n ? Object.entries(cart).map(([k, q]) => lineHTML(k, q)).join("")
      : `<div class="empty"><img src="/assets/img/sticker-burger-sm.webp" alt="" width="160" height="165"><p><b>Tu pedido está vacío.</b><br>La dieta la dejás en casa 😉</p><a class="btn btn--primary" href="#biguers" data-close-cart>Ver Biguers</a></div>`;
    $("#cartGo").disabled = !n;
    if (F.step === 2) renderStep2();
    updatePhone();
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-add]"); if (a) { e.preventDefault(); add(a.dataset.add); return; }
    const up = e.target.closest("[data-dbl]"); if (up) { makeDouble(up.dataset.dbl); return; }
    const inc = e.target.closest("[data-inc]"); if (inc) { add(inc.dataset.inc); return; }
    const dec = e.target.closest("[data-dec]"); if (dec) { const n = Object.assign({}, cart); n[dec.dataset.dec]--; setCart(n, true); return; }
    if (e.target.closest("[data-open-chat]")) { e.preventDefault(); openChat(); return; }
    if (e.target.closest("[data-close-cart]")) closeCart();
    if (e.target.closest("[data-funnel-start]")) { e.preventDefault(); startFunnel(); }
    if (e.target.closest("[data-new-order]")) { $("#fNext").hidden = false; F.intent = null; F.loc = null; $$("[data-intent]").forEach((x) => x.setAttribute("aria-pressed", "false")); setStep(1); }
  });
  let lastFocus = null;
  function openCart() { lastFocus = document.activeElement; $("#drawer").hidden = false; $("#scrim").hidden = false; $("#cartClose").focus(); document.body.classList.add("cart-open"); syncFloating(); }
  function closeCart() { $("#drawer").hidden = true; $("#scrim").hidden = true; document.body.classList.remove("cart-open"); if (lastFocus) lastFocus.focus(); syncFloating(); }
  $("#cartOpen").addEventListener("click", openCart);
  $("#mbarCart").addEventListener("click", openCart);
  $("#cartClose").addEventListener("click", closeCart);
  $("#scrim").addEventListener("click", closeCart);
  $("#cartGo").addEventListener("click", () => { closeCart(); startFunnel("pickup", null, 2); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("#sheet").hidden) { closeSheet(); return; } if (!$("#drawer").hidden) closeCart(); if (!$("#chat").hidden) closeChat(); if (!mnav.hidden) navBtn.click(); } });

  /* ================= combo builder ================= */
  // Can colours are a design choice for the drink picker, not brand facts.
  const CANS = { "coca-cola": ["#B3201B", "#FCF4C4"], sprite: ["#1E7A45", "#FCF4C4"], fanta: ["#F79837", "#2B1A10"], guarana: ["#2F7D32", "#FCF4C4"], aquarius: ["#DDE9F2", "#2B1A10"], agua: ["#FCF4C4", "#2B1A10"] };
  const drinkName = (d) => d.name.replace(" 500 ml", "");
  const CB = { id: items[0].id, size: "s", drink: B.drinks[0].id };
  $("#cbBurgers").innerHTML = items.map((it) => `<button type="button" role="radio" aria-checked="${it.id === CB.id}" data-cb="${it.id}"><img src="/assets/img/${it.img}-sm.webp" alt="" width="62" height="46" loading="lazy"><span>${esc(it.name)}</span></button>`).join("");
  $("#cbDrinks").innerHTML = B.drinks.map((d) => `<button type="button" role="radio" aria-checked="${d.id === CB.drink}" data-cbdrink="${d.id}">${esc(drinkName(d))}</button>`).join("");
  function renderCombo() {
    const it = items.find((x) => x.id === CB.id); if (it.d == null) CB.size = "s";
    const key = `${it.id}-${CB.size}-combo`, dr = B.drinks.find((d) => d.id === CB.drink), dn = drinkName(dr);
    $$("#cbBurgers button").forEach((b) => b.setAttribute("aria-checked", b.dataset.cb === CB.id));
    $$("#cbDrinks button").forEach((b) => b.setAttribute("aria-checked", b.dataset.cbdrink === CB.drink));
    $$("#cbSize button").forEach((b) => { b.setAttribute("aria-checked", b.dataset.cbsize === CB.size); b.disabled = b.dataset.cbsize === "d" && it.d == null; });
    $("#cbImg").src = `/assets/img/${it.img}.webp`;
    const c = CANS[dr.id] || ["#FCF4C4", "#2B1A10"]; $("#cbCan").style.background = c[0]; $("#cbCan").style.color = c[1]; $("#cbCanT").textContent = dn.toUpperCase();
    $("#cbSum").innerHTML = `<p><span>${esc(it.name)} ${B.sizes[CB.size]}</span><span>${it[CB.size]}</span></p><p><span>Combo · papas + ${esc(dn)}</span><span>${B.comboUpgrade.price}</span></p>`;
    $("#cbAdd").textContent = `Agregar combo · ${money(CAT[key].price)}`;
    $("#cbAdd").dataset.key = key;
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cb]"); if (b) { CB.id = b.dataset.cb; renderCombo(); return; }
    const z = e.target.closest("[data-cbsize]"); if (z && !z.disabled) { CB.size = z.dataset.cbsize; renderCombo(); return; }
    const d = e.target.closest("[data-cbdrink]"); if (d) { CB.drink = d.dataset.cbdrink; renderCombo(); }
  });
  $("#cbAdd").addEventListener("click", () => {
    const key = $("#cbAdd").dataset.key, dn = drinkName(B.drinks.find((d) => d.id === CB.drink));
    comboDrinks[key] = (comboDrinks[key] || []).slice(0, cart[key] || 0).concat(dn);
    addMany({ [key]: 1 }, `${CAT[key].name} con ${dn}`);
  });
  renderCombo();

  /* ================= customise sheet (opened from a menu card) ================= */
  const SH = { id: null, size: "s", combo: false, x: {}, sides: {} };
  let shFocus = null;
  const accomp = B.sides.concat(B.drinks);
  function openSheet(id) {
    const it = items.find((x) => x.id === id); if (!it) return;
    const card = $(`.card[data-id="${id}"]`);
    Object.assign(SH, { id, size: it[cardSize[id] || size] == null ? "s" : cardSize[id] || size, combo: !!(card && $("input", card).checked), x: {}, sides: {} });
    shFocus = document.activeElement;
    $("#shImg").src = `/assets/img/${it.img}-sm.webp`; $("#shImg").alt = `Biguer ${it.name}`;
    $("#shT").textContent = it.name;
    $("#shSize").hidden = it.d == null;
    $("#shExtras").innerHTML = B.extras.map((x) => `<li data-x="${x.id}"><span class="nm">${esc(x.name)}</span><span class="pr">+${x.price}</span>
      <span class="qty"><button type="button" data-shx="${x.id}" data-d="-1" aria-label="Quitar ${esc(x.name)}">−</button><b>0</b><button type="button" data-shx="${x.id}" data-d="1" aria-label="Sumar ${esc(x.name)}">+</button></span></li>`).join("");
    $("#shSides").innerHTML = accomp.map((x) => `<button type="button" class="chip" data-shside="${x.id}" aria-pressed="false">${esc(drinkName(x))} · ${x.price}</button>`).join("");
    renderSheet();
    $("#sheet").hidden = false; document.body.classList.add("sheet-open"); $("#shClose").focus(); syncFloating();
  }
  function closeSheet() { $("#sheet").hidden = true; document.body.classList.remove("sheet-open"); if (shFocus) shFocus.focus(); syncFloating(); }
  const shKey = () => `${SH.id}-${SH.size}${SH.combo ? "-combo" : ""}`;
  function renderSheet() {
    $$("#shSize button").forEach((b) => b.setAttribute("aria-checked", b.dataset.shsize === SH.size));
    $("#shCombo").checked = SH.combo;
    $("#shBase").textContent = money(CAT[shKey()].price);
    $$("#shExtras li").forEach((li) => { const q = SH.x[li.dataset.x] || 0; $("b", li).textContent = q; li.classList.toggle("on", q > 0); });
    $$("#shSides [data-shside]").forEach((b) => b.setAttribute("aria-pressed", !!SH.sides[b.dataset.shside]));
    const tot = CAT[shKey()].price + Object.entries(SH.x).reduce((a, [k, q]) => a + CAT[k].price * q, 0) + Object.keys(SH.sides).reduce((a, k) => a + CAT[k].price, 0);
    $("#shAdd").innerHTML = `<span>Agregar al pedido</span><span>${money(tot)}</span>`;
  }
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-custom]"); if (c) { openSheet(c.dataset.custom); return; }
    if ($("#sheet").hidden) return;
    if (e.target === $("#sheet")) { closeSheet(); return; }
    const z = e.target.closest("[data-shsize]"); if (z) { SH.size = z.dataset.shsize; renderSheet(); return; }
    const x = e.target.closest("[data-shx]"); if (x) { const k = x.dataset.shx; SH.x[k] = Math.max(0, Math.min(9, (SH.x[k] || 0) + +x.dataset.d)); if (!SH.x[k]) delete SH.x[k]; renderSheet(); return; }
    const sd = e.target.closest("[data-shside]"); if (sd) { const k = sd.dataset.shside; if (SH.sides[k]) delete SH.sides[k]; else SH.sides[k] = 1; renderSheet(); }
  });
  $("#shCombo").addEventListener("change", (e) => { SH.combo = e.target.checked; renderSheet(); });
  $("#shClose").addEventListener("click", closeSheet);
  $("#shAdd").addEventListener("click", () => {
    const map = Object.assign({ [shKey()]: 1 }, SH.x); Object.keys(SH.sides).forEach((k) => { map[k] = (map[k] || 0) + 1; });
    const extra = Object.values(map).reduce((a, q) => a + q, 0) - 1;
    addMany(map, `${CAT[shKey()].name}${extra ? ` + ${extra} ${extra === 1 ? "extra" : "extras"}` : ""}`);
    closeSheet();
  });

  /* ================= order box ================= */
  const intents = [
    { id: "pickup", t: "Para recoger", s: "Pedí y pasá por tu Biguer", i: '<svg viewBox="0 0 24 24"><path d="M4 9l1-5h14l1 5M4 9h16v11H4zM9 20v-6h6v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>', e: "🛍️" },
    ...(B.config.delivery ? [{ id: "delivery", t: "Delivery", s: "Te la llevamos", i: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6h12v10H2zM14 9h4l3 3v4h-7M6 19a2 2 0 1 0 0.01 0M17 19a2 2 0 1 0 0.01 0"/></svg>', e: "🛵" }] : []),
    { id: "table", t: "Mesa o grupo", s: "Venís con tu gente", i: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11a3 3 0 1 0 0-6a3 3 0 1 0 0 6M3 20c0-3 3-5 6-5s6 2 6 5M16 11a2.5 2.5 0 1 0 0-5M21 20c0-2.5-1.5-4-4-4.5"/></svg>', e: "🎉" },
    { id: "question", t: "Consulta", s: "Preguntanos lo que quieras", i: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>', e: "💬" },
  ];
  let obIntent = "pickup";
  const obIntents = intents.filter((x) => x.id === "pickup" || x.id === "delivery" || x.id === "table");
  $("#obSeg").innerHTML = obIntents.map((x, i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-ob="${x.id}">${x.i}${x.t}</button>`).join("");
  $$("#obSeg button").forEach((b) => b.addEventListener("click", () => { obIntent = b.dataset.ob; $$("#obSeg button").forEach((x) => x.setAttribute("aria-checked", x === b)); }));
  $("#orderbox").addEventListener("submit", (e) => { e.preventDefault(); startFunnel(obIntent, $("#obBranch").value, 2); });

  /* ================= funnel ================= */
  const F = { step: 1, intent: null, branch: null, when: "asap", event: {}, topic: "", loc: null };
  const me = store.get("biguer_me", {});
  if (me.name) $("#fName").value = me.name; if (me.phone) $("#fPhone").value = me.phone;
  if (me.address) $("#fAddr").value = me.address; if (me.ref) $("#fRef").value = me.ref;
  $("#fShipNote").textContent = B.config.deliveryNote || "";
  $("#fLoc").addEventListener("click", () => {
    const st = $("#fLocSt");
    if (!navigator.geolocation) { st.textContent = "Tu navegador no comparte ubicación. Escribí la dirección 🙂"; return; }
    st.textContent = "Buscando tu ubicación…";
    navigator.geolocation.getCurrentPosition((pos) => {
      F.loc = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) };
      st.innerHTML = `✓ Ubicación lista · <a href="https://maps.google.com/?q=${F.loc.lat},${F.loc.lng}" target="_blank" rel="noopener">ver en el mapa</a>`;
      $("#fLoc").textContent = "📍 Ubicación compartida ✓"; $("#fLoc").setAttribute("aria-pressed", "true"); msg(""); updatePhone();
    }, () => { st.textContent = "No pudimos leer tu ubicación. Escribí la dirección y una referencia."; }, { enableHighAccuracy: true, timeout: 10000 });
  });
  $("#steps").innerHTML = [1, 2, 3, 4].map((n) => `<li data-n="${n}"></li>`).join("");
  $("#intentOpts").innerHTML = intents.map((x) => `<button type="button" class="opt" data-intent="${x.id}" aria-pressed="false"><span class="opt__i" aria-hidden="true">${x.i}</span><span class="opt__t"><b>${x.t}</b><small>${x.s}</small></span><span class="opt__go" aria-hidden="true">→</span></button>`).join("");
  $$("[data-intent]").forEach((b) => b.addEventListener("click", () => { F.intent = b.dataset.intent; $$("[data-intent]").forEach((x) => x.setAttribute("aria-pressed", x === b)); fillBranchSelects(); setStep(2); }));
  $("#whenChips").innerHTML = `<button type="button" class="chip" data-when="asap" aria-pressed="true">Lo antes posible</button><button type="button" class="chip" data-when="later" aria-pressed="false">Programar hora</button>`;
  $$("[data-when]").forEach((b) => b.addEventListener("click", () => { F.when = b.dataset.when; $$("[data-when]").forEach((x) => x.setAttribute("aria-pressed", x === b)); $("#fWhen").hidden = F.when !== "later"; updatePhone(); }));
  ["#fName", "#fPhone", "#fBranch", "#fNote", "#fWhen", "#fAddr", "#fRef"].forEach((s) => $(s).addEventListener("input", updatePhone));
  $("#fPhone").addEventListener("input", (e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 8); });

  function startFunnel(intent, branch, step) {
    if (intent) { F.intent = intent; $$("[data-intent]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.intent === intent)); }
    fillBranchSelects();
    if (branch) $("#fBranch").value = branch;
    setStep(step || (F.intent ? 2 : 1));
    $("#pedido").scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  }
  function setStep(n) {
    F.step = n;
    $$(".step").forEach((s) => s.classList.toggle("is-on", +s.dataset.step === n));
    $$("#steps li").forEach((li) => { const k = +li.dataset.n; li.classList.toggle("done", k < n); li.classList.toggle("on", k === n); });
    $("#fBack").hidden = n === 1;
    $("#fNext").hidden = n === 1;
    $("#fNext").textContent = n === 4 ? "Enviar por WhatsApp →" : "Siguiente →";
    $("#addrField").hidden = F.intent !== "delivery";
    $('label[for="fBranch"]').textContent = F.intent === "delivery" ? "¿Desde qué sucursal te la enviamos?" : F.intent === "table" ? "¿A qué sucursal vienen?" : "¿Dónde la recogés?";
    msg("");
    if (n === 2) renderStep2();
    if (n === 4) renderReview();
    updatePhone();
  }
  function msg(t, err) { const m = $("#fMsg"); m.textContent = t; m.classList.toggle("err", !!err); }
  function renderStep2() {
    const box = $("#step2");
    if (F.intent === "table") {
      box.innerHTML = `<div class="field"><label for="evDate">Fecha</label><input id="evDate" type="date" value="${esc(F.event.date || "")}"></div>
        <div class="field"><label for="evPeople">¿Cuántos son?</label><input id="evPeople" type="number" min="2" max="80" value="${esc(F.event.people || "")}"></div>
        <div class="field"><label for="evWhy">Ocasión <small>(opcional)</small></label><input id="evWhy" maxlength="80" value="${esc(F.event.why || "")}" placeholder="Cumple, after office…"></div>
        <p class="mini">Te confirmamos disponibilidad por WhatsApp. ¿Querés dejar el pedido listo? Sumá Biguers abajo.</p>` + cartBox();
      ["#evDate", "#evPeople", "#evWhy"].forEach((s) => $(s).addEventListener("input", () => { F.event = { date: $("#evDate").value, people: $("#evPeople").value, why: $("#evWhy").value }; updatePhone(); }));
    } else if (F.intent === "question") {
      box.innerHTML = `<div class="field"><label for="qTopic">¿Qué querés saber?</label><input id="qTopic" maxlength="200" value="${esc(F.topic)}" placeholder="Horarios, ingredientes, eventos…"></div>
        <button type="button" class="btn btn--accent" data-open-chat>Preguntale a BigIA ✦</button>`;
      $("#qTopic").addEventListener("input", (e) => { F.topic = e.target.value; updatePhone(); });
    } else box.innerHTML = cartBox();
  }
  function cartBox() {
    const n = cartCount();
    const lines = Object.entries(cart).map(([k, q]) => `<li><span>${q}× ${esc(lineName(k))}</span><b>${money(CAT[k].price * q)}</b>
      <span class="qty"><button type="button" data-dec="${k}" aria-label="Quitar">−</button><button type="button" data-inc="${k}" aria-label="Agregar">+</button></span></li>`).join("");
    const pick = Object.values(CAT).filter((x) => x.kind === "main" || x.kind === "combo" || x.kind === "side" || x.kind === "drink")
      .map((x) => `<button type="button" data-add="${x.id}">${x.img ? `<img src="/assets/img/${x.img}-sm.webp" alt="" width="46" height="34" loading="lazy">` : ""}<span>${esc(x.name)}</span><b>${money(x.price)}</b></button>`).join("");
    const keys = Object.keys(cart);
    const hasMain = keys.some((k) => CAT[k].kind === "main"), hasCombo = keys.some((k) => CAT[k].kind === "combo");
    const hasSide = keys.some((k) => CAT[k].kind === "side"), hasDrink = keys.some((k) => CAT[k].kind === "drink");
    const nudge = hasMain && !hasCombo && !hasSide ? `<div class="nudge"><img src="/assets/img/papas-sm.webp" alt="" width="60" height="43"><p><b>¿Le sumás papas?</b> O tocá “Hacela combo” en el menú: papas + bebida por Bs 20.</p><button type="button" class="btn btn--accent btn--sm" data-add="papas">+ Papas ${money(CAT.papas.price)}</button></div>`
      : hasMain && !hasCombo && !hasDrink ? `<div class="nudge"><p><b>¿Y para tomar?</b></p><button type="button" class="btn btn--accent btn--sm" data-add="coca-cola">+ Coca Cola ${money(CAT["coca-cola"].price)}</button></div>` : "";
    return nudge + `<div class="mini-cart">${n ? `<ul>${lines}</ul><div class="tot"><span>Total</span><b>${money(cartTotal())}</b></div>` : `<p>Tu pedido está vacío. Elegí abajo 👇</p>`}</div>
      <p class="lbl"><b>Agregá</b></p><div class="picker">${pick}</div>`;
  }
  function phoneOk(v) { return /^[67]\d{7}$/.test(v); }
  function details() {
    return { name: $("#fName").value.trim(), phone: $("#fPhone").value.trim(), branch: $("#fBranch").value, note: $("#fNote").value.trim(),
      when: F.when === "later" && $("#fWhen").value ? $("#fWhen").value : "asap", address: $("#fAddr").value.trim(), ref: $("#fRef").value.trim(), loc: F.loc };
  }
  function validate(n) {
    if (n === 2 && (F.intent === "pickup" || F.intent === "delivery") && !cartCount()) return "Agregá al menos una Biguer a tu pedido.";
    if (n === 2 && F.intent === "table" && (!$("#evDate").value || !$("#evPeople").value)) return "Contanos la fecha y cuántos son.";
    if (n === 3) {
      const d = details();
      if (!d.name) return "¿Cómo te llamás?";
      if (!phoneOk(d.phone)) return "Tu WhatsApp tiene que tener 8 dígitos y empezar con 6 o 7.";
      if (F.intent === "delivery" && !d.address && !d.loc) return "¿A dónde te la llevamos? Escribí la dirección o tocá “Usar mi ubicación”.";
      if (d.when !== "asap") {
        const b = branchById(d.branch); const now = B.nowLocal(); const h = b && b.hours[now.day];
        if (b && (!h || B.toMin(d.when) < B.toMin(h[0]) || B.toMin(d.when) >= B.toMin(h[1]))) return `${b.name} hoy atiende ${h ? h.join(" a ") : "— hoy está cerrada"}.`;
        if (B.toMin(d.when) < now.minutes) return "Esa hora ya pasó. Elegí una más tarde.";
      }
    }
    return "";
  }
  const intentLabel = { pickup: "para recoger", delivery: "con delivery", table: "para venir en grupo", question: "" };
  function waText(code, trackUrl) {
    const d = details(), b = branchById(d.branch);
    let t = "¡Hola BIGUER! 🍔";
    if (F.intent === "question") return `${t}\nTengo una consulta: ${F.topic || "…"}\n\n— ${d.name || ""}`;
    t += ` Quiero hacer un pedido ${intentLabel[F.intent] || ""}${b ? ` en ${b.name}` : ""}.\n`;
    if (F.intent === "table") t += `\n📅 ${F.event.date || "fecha"} · ${F.event.people || "?"} personas${F.event.why ? ` · ${F.event.why}` : ""}\n`;
    const ls = Object.entries(cart);
    if (ls.length) { t += "\n" + ls.map(([k, q]) => `• ${q}× ${lineName(k)} — ${money(CAT[k].price * q)}`).join("\n") + `\n*Total: ${money(cartTotal())}*${F.intent === "delivery" ? " + envío (por confirmar)" : ""}\n`; }
    if (d.name) t += `\n👤 ${d.name}`;
    if (d.phone) t += `\n📱 +591 ${d.phone}`;
    t += `\n⏰ ${d.when === "asap" ? "Lo antes posible" : `A las ${d.when}`}`;
    if (F.intent === "delivery") {
      if (d.address) t += `\n📍 ${d.address}${d.ref ? ` (${d.ref})` : ""}`;
      if (d.loc) t += `\n📌 https://maps.google.com/?q=${d.loc.lat},${d.loc.lng}`;
      t += `\n🛵 ¿Cuánto sale el envío a mi zona?`;
    }
    if (d.note) t += `\n📝 ${d.note}`;
    if (code) t += `\n\nPedido ${code}`;
    if (trackUrl) t += `\nSeguí tu Biguer: ${trackUrl}`;
    return t;
  }
  function updatePhone() {
    const n = cartCount(); $("#fTot").innerHTML = n && (F.intent === "pickup" || F.intent === "delivery" || F.intent === "table") ? `${n} ${n === 1 ? "ítem" : "ítems"} · <b>${money(cartTotal())}</b>${F.intent === "delivery" ? " + envío" : ""}` : "";
    const d = details(), b = branchById(d.branch);
    $("#pmTo").textContent = b ? `BIGUER ${b.name}` : "BIGUER";
    $("#pmMsg").textContent = F.intent ? waText() : "¡Hola BIGUER! Quiero hacer un pedido";
  }
  function renderReview() {
    const d = details(), b = branchById(d.branch);
    const ls = Object.entries(cart);
    $("#review").innerHTML = `<div class="receipt"><p class="receipt__h">${esc((intents.find((x) => x.id === F.intent) || {}).e || "")} ${F.intent === "delivery" ? "Delivery" : F.intent === "table" ? "Mesa o grupo" : "Para recoger"} · ${esc(b ? b.name : "")}</p>
      ${ls.length ? `<ul style="list-style:none;margin:0;padding:0">${ls.map(([k, q]) => `<li style="display:flex;justify-content:space-between"><span>${q}× ${esc(lineName(k))}</span><b>${money(CAT[k].price * q)}</b></li>`).join("")}</ul>
        <p style="display:flex;justify-content:space-between;font-weight:700;border-top:1px dashed #d9c58a;padding-top:8px"><span>Total</span><span>${money(cartTotal())}</span></p>` : ""}
      <dl><dt>Tipo</dt><dd>${esc(intents.find((x) => x.id === F.intent)?.t || "")}</dd>
      <dt>Sucursal</dt><dd>${esc(b ? b.name : "Consultas generales")}</dd><dt>Nombre</dt><dd>${esc(d.name)}</dd><dt>WhatsApp</dt><dd>+591 ${esc(d.phone)}</dd>
      <dt>Hora</dt><dd>${d.when === "asap" ? "Lo antes posible" : esc(d.when)}</dd>${d.note ? `<dt>Nota</dt><dd>${esc(d.note)}</dd>` : ""}
      ${F.intent === "delivery" ? `<dt>Entrega</dt><dd>${esc(d.address || "Ubicación compartida")}${d.ref ? ` · ${esc(d.ref)}` : ""}${d.loc ? ` · <a href="https://maps.google.com/?q=${d.loc.lat},${d.loc.lng}" target="_blank" rel="noopener">mapa ↗</a>` : ""}</dd>` : ""}</dl>
      ${F.intent === "delivery" ? `<p class="receipt__ship">🛵 ${esc(B.config.deliveryNote || "")}</p>` : ""}</div>`;
  }
  $("#fBack").addEventListener("click", () => setStep(Math.max(1, F.step - 1)));
  $("#fNext").addEventListener("click", async () => {
    const err = validate(F.step); if (err) { msg(err, true); return; }
    if (F.intent === "question" && F.step === 2) { setStep(3); return; }
    if (F.step < 4) { setStep(F.step + 1); return; }
    await send();
  });
  const DB_ERR = {
    store_paused: "Esta sucursal pausó los pedidos por un momento. Probá con la otra o escribinos.",
    delivery_unavailable: "Por ahora no hacemos delivery desde esta sucursal.",
    pickup_unavailable: "Esta sucursal no está tomando pedidos para recoger ahora.",
    invalid_phone: "Revisá tu número de WhatsApp (8 dígitos).",
    missing_address: "Falta tu dirección.",
    rate_limited: "Recibimos varios pedidos seguidos de este número. Esperá unos minutos.",
    customer_blocked: "No pudimos registrar el pedido. Escribinos por WhatsApp.",
  };
  function dbMsg(code) { if (!code) return ""; if (code.startsWith("sold_out:")) return `Se nos acabó ${code.slice(9)} en esta sucursal 😢 Cambiala por otra Biguer.`; return DB_ERR[code] || ""; }
  async function placeOrder(payload) {
    if (!CFG.supabaseUrl || !CFG.supabaseKey) return { offline: true };
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/place_order`, { method: "POST", signal: ctl.signal,
        headers: { apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ payload }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const m = String(j.message || j.hint || ""); return { error: m.replace(/^.*?:\s*/, "") ? m : "unknown" }; }
      return j;
    } catch { return { offline: true }; } finally { clearTimeout(t); }
  }
  let sendRef = null;
  async function send() {
    const d = details(), b = branchById(d.branch);
    const target = b ? b.whatsapp : B.config.callCenter;
    let code = null, trackUrl = null, res = null;
    const btn = $("#fNext"); btn.disabled = true; msg("Registrando tu pedido…");
    if ((F.intent === "pickup" || F.intent === "delivery") && cartCount()) {
      sendRef = sendRef || `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      res = await placeOrder({ client_ref: sendRef, channel: "web", store: d.branch, service: F.intent === "delivery" ? "delivery" : "pickup",
        customer_name: d.name, customer_phone: d.phone,
        address: F.intent === "delivery" ? [d.address, d.ref, d.loc ? `https://maps.google.com/?q=${d.loc.lat},${d.loc.lng}` : ""].filter(Boolean).join(" · ") || null : null, scheduled_for: d.when === "asap" ? null : d.when,
        notes: [Object.keys(cart).filter((k) => drinksOf(k)).map((k) => `${CAT[k].name}: ${drinksOf(k)}`).join(" · "), d.note].filter(Boolean).join(" · ") || null,
        items: Object.entries(cart).map(([id, qty]) => ({ id, qty })) });
      if (res && res.error) {
        const codeErr = res.error.split(" ").pop();
        // Delivery not switched on in the backoffice yet: still send it to the branch by WhatsApp.
        const m = /delivery_unavailable/.test(res.error) ? "" : (dbMsg(codeErr) || dbMsg(res.error));
        if (m) { msg(m, true); btn.disabled = false; return; }
      }
      if (res && res.ok) { code = res.code; trackUrl = `${CFG.siteUrl || location.origin}${B.config.trackPath}?t=${res.tracking_token}`; }
    }
    const url = waLink(target, waText(code, trackUrl));
    if ($("#fRemember").checked) store.set("biguer_me", { name: d.name, phone: d.phone, address: d.address, ref: d.ref }); else store.set("biguer_me", {});
    const hist = store.get("biguer_history", []);
    if (cartCount()) { hist.unshift({ id: code || `local-${Date.now()}`, at: Date.now(), branch: d.branch, service: F.intent, cart: Object.assign({}, cart), track: res && res.tracking_token }); store.set("biguer_history", hist.slice(0, 3)); }
    $("#review").insertAdjacentHTML("beforeend", `<div class="success" style="margin-top:14px"><span>¡Listo! ${code ? "Tu pedido es" : "Abrimos WhatsApp con tu pedido"}</span>${code ? `<b class="code">${esc(code)}</b>` : ""}
      <p class="success__p">${F.intent === "delivery" ? "Enviá el mensaje y la sucursal te confirma el costo del envío y el tiempo de llegada." : F.intent === "table" ? "Enviá el mensaje y te confirmamos la mesa." : "Enviá el mensaje y te avisamos cuando tu Biguer esté lista para recoger."}</p>
      <a class="btn btn--wa btn--lg" href="${url}" target="_blank" rel="noopener" data-wa-final>Abrir WhatsApp ${b ? esc(b.name) : ""}</a>${trackUrl ? `<a class="btn btn--cream" href="${esc(trackUrl)}">📍 Seguí tu Biguer</a>` : ""}
      <button type="button" class="btn btn--ghost" data-new-order>Hacer otro pedido</button></div>`);
    msg(code ? "Pedido registrado ✓" : "");
    window.open(url, "_blank", "noopener");
    btn.disabled = false; btn.hidden = true;
    sendRef = null; setCart({}, true);
  }
  setStep(1);

  /* ================= story + feed ================= */
  $("#stEye").textContent = B.story.eyebrow;
  $("#st-t").innerHTML = esc(B.story.title).replace("BIGUERS", '<span class="hl">BIGUERS</span>');
  $("#stBody").innerHTML = B.story.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("");
  $("#stLine").innerHTML = B.story.timeline.map((t) => `<li><b>${esc(t.year)}</b><span>${esc(t.text)}</span></li>`).join("");
  const igIco = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  $("#igGrid").innerHTML = B.feed.map((p) => `<a href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="${esc(p.alt)} en Instagram">${igIco}<img src="/assets/img/${p.img}-sm.webp" alt="" loading="lazy" width="520" height="400"><span>${esc(p.alt)}</span></a>`).join("");
  $("#yr").textContent = new Date().getFullYear();

  /* reveal */
  const rio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); rio.unobserve(e.target); } }), { threshold: .12 });
  $$(".reveal").forEach((x) => rio.observe(x));

  /* mobile bar + floating chat visibility */
  const vis = { hero: true, funnel: false, footer: false };
  const vio = new IntersectionObserver((es) => es.forEach((e) => { vis[e.target.dataset.v] = e.isIntersecting; syncFloating(); }), { threshold: .05 });
  $(".hero").dataset.v = "hero"; $("#pedido").dataset.v = "funnel"; $("#ftr").dataset.v = "footer";
  [$(".hero"), $("#pedido"), $("#ftr")].forEach((x) => vio.observe(x));
  function syncFloating() {
    const chatOpen = !$("#chat").hidden, cartOpen = !$("#drawer").hidden || !$("#sheet").hidden;
    $("#mbar").classList.toggle("hide", vis.hero || vis.funnel || vis.footer || chatOpen || cartOpen);
    $("#chatFab").classList.toggle("hide", vis.footer || chatOpen);
  }

  renderTicker(); renderStatus(); renderCart();
  setInterval(renderStatus, 60000);

  /* ======================================================================
     BigIA chat
     ====================================================================== */
  const log = $("#chatLog");
  let state = sstore.get("bigia_state", null) || { cart: {}, order: {}, stage: "browsing", history: [] };
  let msgs = sstore.get("bigia_msgs", []);
  let busy = false;
  function persist() { sstore.set("bigia_state", state); sstore.set("bigia_msgs", msgs.slice(-20)); }
  function md(s) {
    const e = esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*(.+?)\*/g, "<b>$1</b>");
    const lines = e.split(/\n/); let out = "", inList = false;
    lines.forEach((l) => { const m = l.match(/^\s*[-•]\s+(.*)/);
      if (m) { if (!inList) { out += "<ul>"; inList = true; } out += `<li>${m[1]}</li>`; }
      else { if (inList) { out += "</ul>"; inList = false; } if (l.trim()) out += `<p>${l}</p>`; } });
    return out + (inList ? "</ul>" : "");
  }
  function bubble(role, text) { const d = document.createElement("div"); d.className = `msg msg--${role === "user" ? "me" : "bot"}`; d.innerHTML = role === "user" ? esc(text) : md(text); log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
  function card(html, cls) { const d = document.createElement("div"); d.className = `ccard ${cls || ""}`; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
  function chips(list) {
    $("#chatChips").innerHTML = (list || []).map((o) => `<button class="chip" type="button">${esc(o)}</button>`).join("");
    $$("#chatChips .chip").forEach((c) => c.addEventListener("click", () => ask(c.textContent)));
  }
  function starterChips() {
    const h = store.get("biguer_history", []);
    chips([...(h.length ? ["🍔 Lo de siempre"] : []), "¿Qué me recomendás?", "Quiero pedir", "¿Qué sucursal está abierta?", "¿Cuánto sale el combo?"]);
  }
  function greet() {
    if (msgs.length) { msgs.forEach((m) => bubble(m.role, m.content)); return; }
    const g = "¡Hola! Soy **BigIA** ✦, el asistente de BIGUER. Decime qué Biguer se te antoja y te armo el pedido en un toque 🍔";
    bubble("assistant", g); msgs.push({ role: "assistant", content: g }); persist();
  }
  let chatInit = false;
  function openChat() {
    $("#chat").hidden = false; document.body.classList.add("chat-open");
    if (!chatInit) { chatInit = true; greet(); starterChips(); }
    setTimeout(() => $("#chatText").focus(), 50); syncFloating();
  }
  function closeChat() { $("#chat").hidden = true; document.body.classList.remove("chat-open"); stopVoice(); syncFloating(); }
  $("#chatClose").addEventListener("click", closeChat);
  $("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#chatText").value.trim(); if (v) ask(v); });

  const safeWa = (u) => typeof u === "string" && u.startsWith("https://wa.me/");
  const safeTrack = (u) => typeof u === "string" && /^(https:\/\/[^/]+)?\/seguimiento\/\?t=[0-9a-f-]{36}$/i.test(u);
  function cartCardHTML(c) {
    const ls = Object.entries(c || {}).filter(([k]) => CAT[k]);
    const tot = ls.reduce((a, [k, q]) => a + CAT[k].price * q, 0);
    return `<h4>🛍️ Tu pedido</h4>${ls.length ? `<ul>${ls.map(([k, q]) => `<li><span>${q}× ${esc(lineName(k))}</span><b>${money(CAT[k].price * q)}</b></li>`).join("")}</ul><div class="tot"><span>Total</span><span>${money(tot)}</span></div>` : "<p>Vacío</p>"}`;
  }
  async function ask(text) {
    if (busy) return;
    $("#chatText").value = ""; chips([]);
    if (/^🍔\s*lo de siempre$/i.test(text)) text = "🍔";
    bubble("user", text); msgs.push({ role: "user", content: text }); persist();
    busy = true;
    const typing = document.createElement("div"); typing.className = "msg msg--bot typing"; typing.innerHTML = "<i></i><i></i><i></i>"; log.appendChild(typing); log.scrollTop = log.scrollHeight;
    voiceState("thinking");
    state.cart = cart; state.history = store.get("biguer_history", []).map((h) => ({ id: h.id, at: h.at, branch: h.branch, service: h.service === "delivery" ? "delivery" : "pickup", cart: h.cart, track: h.track }));
    let botDiv = null, botText = "", cartDiv = null, spoken = "";
    try {
      const r = await fetch("/api/bigia", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: msgs.slice(-16), state, channel: voice.on ? "voice" : "text" }) });
      if (!r.ok) {
        typing.remove(); msgs.pop(); persist();
        const t = r.status === 429 ? "Muchas preguntas seguidas 😅 Esperá un minuto." : [503, 404, 501, 405].includes(r.status) ? "BigIA se está preparando 🛠️ Muy pronto vas a poder pedir acá." : "Se cortó la conexión.";
        card(`<p>${t}</p><a class="btn btn--primary btn--sm" href="#biguers">Ver el menú</a> <a class="btn btn--dark btn--sm" href="#pedido">Pedir por WhatsApp</a>`);
        busy = false; voiceState("idle"); starterChips(); return;
      }
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = "";
      typing.remove();
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
          let ev; try { ev = JSON.parse(line); } catch { continue; }
          handle(ev);
        }
      }
      function handle(ev) {
        switch (ev.type) {
          case "text": if (!botDiv) botDiv = bubble("assistant", ""); botText += ev.text; botDiv.innerHTML = md(botText); log.scrollTop = log.scrollHeight; break;
          case "cart": setCart(ev.cart, true); bump(); if (cartDiv) cartDiv.innerHTML = cartCardHTML(ev.cart); else cartDiv = card(cartCardHTML(ev.cart)); botDiv = null; break;
          case "options": chips(ev.options); break;
          case "readback": card(`<h4>🧾 Revisá tu pedido</h4><div>${md(ev.summary)}</div>`); chips(["Sí, confirmar", "Cambiar algo"]); botDiv = null; break;
          case "location": { const c = card(`<button class="btn btn--primary btn--sm" type="button">📍 Compartir mi ubicación</button>`);
            c.querySelector("button").addEventListener("click", () => navigator.geolocation && navigator.geolocation.getCurrentPosition((p) => {
              state.order = Object.assign({}, state.order, { location: { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) } }); persist(); ask("📍 Ubicación compartida");
            }, () => toast("No pudimos leer tu ubicación"))); break; }
          case "order": if (safeWa(ev.url)) {
            card(`<h4>✅ Pedido ${esc(ev.id)} listo</h4><p>Total ${money(ev.total)} · ${esc(ev.branch || "")}</p><a class="btn btn--wa" href="${esc(ev.url)}" target="_blank" rel="noopener">Enviar por WhatsApp a ${esc(ev.branch || "BIGUER")}</a>${safeTrack(ev.track) ? `<a class="btn btn--cream" href="${esc(ev.track)}">📍 Seguí tu Biguer</a>` : ""}`, "ccard--ok");
            if (ev.entry) { const h = store.get("biguer_history", []); h.unshift(ev.entry); store.set("biguer_history", h.slice(0, 3)); }
            botDiv = null; } break;
          case "track": if (safeTrack(ev.url)) { card(`<a class="btn btn--primary" href="${esc(ev.url)}">📍 Seguí tu Biguer ${esc(ev.code || "")}</a>`); botDiv = null; } break;
          case "handoff": if (safeWa(ev.url)) { card(`<a class="btn btn--wa" href="${esc(ev.url)}" target="_blank" rel="noopener">Hablar con una persona${ev.to ? ` · ${esc(ev.to)}` : ""}</a>`); botDiv = null; } break;
          case "state": state = ev.state; break;
          case "error": card(`<p>Uy, algo falló 😅</p><a class="btn btn--primary btn--sm" href="#biguers">Ver el menú</a> <a class="btn btn--dark btn--sm" href="#pedido">Pedir por WhatsApp</a>`); break;
        }
      }
      if (botText) { msgs.push({ role: "assistant", content: botText }); spoken = botText; }
      persist();
    } catch {
      typing.remove(); msgs.pop(); persist();
      card(`<p>Se cortó la conexión 📶</p><a class="btn btn--primary btn--sm" href="#biguers">Ver el menú</a> <a class="btn btn--dark btn--sm" href="#pedido">Pedir por WhatsApp</a>`);
    }
    busy = false;
    if (!$("#chatChips").children.length) starterChips();
    if (voice.on && spoken) speak(spoken); else voiceState("idle");
  }

  /* ---------- voice (Web Speech API) ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voice = { on: false, rec: null, lock: null };
  function voiceState(s) {
    const mic = $("#micBtn"); mic.classList.remove("listening", "thinking", "speaking"); if (s !== "idle") mic.classList.add(s);
    const L = { idle: "Tocá el micrófono y hablá", listening: "Escuchando…", thinking: "Pensando…", speaking: "Hablando… tocá para interrumpir" };
    $("#voiceSt").textContent = L[s] || L.idle; $("#voiceBar").classList.toggle("live", s === "listening" || s === "speaking");
  }
  function stopVoice() { try { voice.rec && voice.rec.abort(); } catch {} if (window.speechSynthesis) speechSynthesis.cancel(); voiceState("idle"); if (voice.lock) { voice.lock.release().catch(() => {}); voice.lock = null; } }
  if (SR) {
    $("#micBtn").hidden = false; $("#voiceBar").hidden = false;
    $("#micBtn").addEventListener("click", async () => {
      if (window.speechSynthesis && speechSynthesis.speaking) { speechSynthesis.cancel(); }
      if ($("#micBtn").classList.contains("listening")) { voice.rec && voice.rec.stop(); return; }
      listen();
    });
  }
  async function listen() {
    voice.on = true;
    try { if ("wakeLock" in navigator && !voice.lock) voice.lock = await navigator.wakeLock.request("screen"); } catch {}
    const rec = new SR(); voice.rec = rec; rec.lang = "es-BO"; rec.interimResults = true; rec.maxAlternatives = 1;
    let final = "";
    rec.onresult = (e) => { let t = ""; for (const r of e.results) { t += r[0].transcript; if (r.isFinal) final = t; } $("#chatText").value = t; };
    rec.onerror = (e) => { voiceState("idle"); if (e.error === "not-allowed") { voice.on = false; toast("Sin permiso de micrófono. Podés escribir 🙂"); } else if (e.error === "language-not-supported") { rec.lang = "es-ES"; } };
    rec.onend = () => { const t = (final || $("#chatText").value).trim(); if (t) ask(t); else voiceState("idle"); };
    voiceState("listening");
    try { rec.start(); } catch { voiceState("idle"); }
  }
  function speakable(t) {
    return t.replace(/\*\*/g, "").replace(/https?:\/\/\S+/g, "").replace(/[\u{1F300}-\u{1FAFF}☀-➿✦]/gu, "")
      .replace(/Bs\.?\s?(\d+)/g, "$1 bolivianos").replace(/^\s*[-•]\s*/gm, "").trim();
  }
  function speak(t) {
    if (!window.speechSynthesis) { voiceState("idle"); return; }
    const u = new SpeechSynthesisUtterance(speakable(t)); u.lang = "es-BO";
    const vs = speechSynthesis.getVoices(); u.voice = vs.find((v) => v.lang === "es-BO") || vs.find((v) => /^es-(US|MX|419|AR)/.test(v.lang)) || vs.find((v) => v.lang.startsWith("es")) || null;
    u.onend = () => { if ($("#handsFree").checked && !$("#chat").hidden) listen(); else voiceState("idle"); };
    voiceState("speaking"); speechSynthesis.speak(u);
  }
})();
