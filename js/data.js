/* BIGUER · The Biguer Way™ — single source of truth.
 * The site, the BigIA assistant tools and the Supabase seed all read this file and catalog().
 * Every fact carries its source. Sources:
 *   [BIO]   https://www.instagram.com/biguer.scz/  (bio, read 2026-12-12)
 *   [MENU]  https://drive.google.com/file/d/1UivHdHFrxjOKnirvgoJv0m_BfzzZpmlD/view  ("Nuestro menú", linked from linktree)
 *   [LT]    https://linktr.ee/bigdogburger.scz  (linktree: branches, WhatsApp per branch)
 *   [P-DIR] https://www.instagram.com/p/DfaoZBqDM_r/  (Santos Dumont address + hours, 2026-11-06)
 *   [P-SA]  https://www.instagram.com/p/Dgkaq_Hm3Xa/  (San Aurelio opening, 2026-12-05)
 *   [P-6]   https://www.instagram.com/p/DgqE3uXAY6V/  (6 years, first night at San Aurelio, 2026-12-07)
 *   [P-250] https://www.instagram.com/p/Dg0CPMxCIQI/  ("El primer día se fueron 250 Chesse Bacon", 2026-12-11)
 */
(function (root) {
  "use strict";

  const BRAND = {
    name: "BIGUER",
    slug: "biguer",
    city: "Santa Cruz de la Sierra",
    slogan: "No vendemos hamburguesas, hacemos BIGUERS", // [BIO]
    tagline: "The Biguer Way™", // [BIO]
    config: {
      callCenter: "59175345585", // [LT] WhatsApp Santos Dumont (no separate call centre is published)
      instagram: "https://www.instagram.com/biguer.scz/", // [BIO]
      tiktok: null, facebook: null, // linked on [LT] but URLs not resolved — needs owner input
      linktree: "https://linktr.ee/bigdogburger.scz",
      menuPdf: "https://drive.google.com/file/d/1UivHdHFrxjOKnirvgoJv0m_BfzzZpmlD/view",
      timezone: "America/La_Paz",
      currency: "Bs",
      currencyWords: "bolivianos",
      locale: "es-BO",
      phonePrefix: "591",
      phoneDigits: 8,
      // [OWNER] Delivery turned on at the owner's request (2026-12-14). Zones and fee are not published:
      // the fee is quoted by the branch over WhatsApp before the order is prepared (needs owner input).
      delivery: true,
      deliveryNote: "El costo de envío depende de tu zona: la sucursal te lo confirma por WhatsApp antes de preparar tu pedido.",
      trackPath: "/seguimiento/",
    },

    // What every Biguer has. [MENU] every burger lists "Carne smasheada … Pan artesanal brioche"
    base: "carne smasheada y pan artesanal brioche",
    sizes: { s: "Simple", d: "Doble" }, // [MENU]
    comboUpgrade: { price: 20, includes: "papas + bebida" }, // [MENU] "CONVIERTE TU BIGUER EN COMBO POR BS. 20 (Papas+bebidas)"

    // [MENU] — prices in Bs, "Simple / Doble"
    menu: [
      {
        id: "biguers", name: "Biguers",
        items: [
          { id: "cheese-bacon", name: "Cheese Bacon", s: 42, d: 52, img: "cheese-bacon", star: true,
            tagline: "La dieta la dejás en casa", // [MENU] sticker text
            desc: "Carne smasheada, doble tocino ahumado, queso cheddar, queso crema y pan artesanal brioche." },
          { id: "tommy", name: "Tommy", s: 42, d: 52, img: "tommy", tagline: "Sweet onion!",
            desc: "Carne smasheada, cebolla caramelizada, tocino ahumado, queso cheddar, pepinillo y pan artesanal brioche." },
          { id: "crispy", name: "Crispy", s: 42, d: 52, img: "crispy", tagline: "Big Biguers, big bites",
            desc: "Carne smasheada, queso cheddar, cebolla crispy, salsa BBQ y pan artesanal brioche." },
          { id: "suiza", name: "Suiza", s: 42, d: 52, img: "suiza", tagline: "The Biguer of your dreams",
            desc: "Carne smasheada, queso mozzarella, champiñones y cebollas salteados con crema de yogurt y pan artesanal brioche." },
          { id: "premium", name: "Biguer Premium", s: 39, d: 49, img: "premium", tagline: "Fresh and tasty!",
            desc: "Carne smasheada, queso cheddar, queso mozzarella, tomate fresco, cebolla blanca, pepinillos, lechuga crujiente y salsa thousand island." },
          { id: "fried-onion", name: "Fried Onion", s: 39, d: 49, img: "fried-onion", tagline: "Say cheese!",
            desc: "Carne smasheada, queso cheddar, cebolla grillada, salsa de la casa y pan artesanal brioche." },
          { id: "big-pina", name: "Big Piña", s: 39, d: 49, img: "big-pina", tagline: "Pineapple and cheese!",
            desc: "Carne smasheada, piña grillada, queso cheddar, queso mozzarella, lechuga fresca, tomate y pan artesanal brioche." },
          { id: "clasica-kids", name: "Clásica Kids", s: 20, d: null, img: "clasica-kids", kids: true,
            tagline: "La BIGUER que nunca te falla",
            desc: "Medallón 100% carne, queso mozzarella, tomate fresco, lechuga crujiente y pan artesanal brioche." },
        ],
      },
    ],

    // [MENU] PAPAS FRITAS 12,00
    sides: [{ id: "papas", name: "Papas fritas", price: 12, img: "papas", desc: "Porción de nuestras deliciosas papas fritas." }],

    // [MENU] BEBIDAS
    drinks: [
      { id: "coca-cola", name: "Coca Cola 500 ml", price: 12 },
      { id: "sprite", name: "Sprite 500 ml", price: 12 },
      { id: "fanta", name: "Fanta 500 ml", price: 12 },
      { id: "guarana", name: "Guaraná 500 ml", price: 12 },
      { id: "aquarius", name: "Aquarius", price: 12 },
      { id: "agua", name: "Agua", price: 12 },
    ],

    // [MENU] EXTRAS
    extras: [
      { id: "x-carne", name: "Carne smasheada extra", price: 15 },
      { id: "x-tocino", name: "Tocino ahumado", price: 6 },
      { id: "x-champinones", name: "Champiñones", price: 6 },
      { id: "x-pina", name: "Piña", price: 6 },
      { id: "x-mozzarella", name: "Mozzarella", price: 5 },
      { id: "x-cheddar", name: "Cheddar", price: 5 },
      { id: "x-pepinillo", name: "Pepinillo", price: 3 },
      { id: "x-salsa", name: "Salsa", price: 3 },
      { id: "x-aji", name: "Ají", price: 3 },
    ],

    // No weekly day promos, monthly special, partner brand or job openings were found in public posts.
    weekly: [],
    special: null,
    partner: null,
    jobs: null,

    // Branches. JS weekday: 0=Sun … 6=Sat. Monday closed ([BIO] "Ma-Do").
    branches: [
      {
        id: "santos-dumont", name: "Santos Dumont",
        address: "Av. Santos Dumont entre 5to y 6to anillo, B/El Deber calle 3", // [P-DIR]
        maps: "https://www.google.com/maps/place/?q=place_id:ChIJY3MFUADp8ZMR7mkMa6LTacA", // [LT]
        whatsapp: "59175345585", // [LT] wa.link/onl1tk
        hours: { 2: ["18:00", "22:30"], 3: ["18:00", "22:30"], 4: ["18:00", "22:30"], // [P-DIR] "Martes a jueves de 18:00 a 22:30"
                 5: ["18:00", "22:45"], 6: ["18:00", "22:45"], 0: ["18:00", "22:45"] }, // [P-DIR] "Viernes a domingo 18:00 a 22:45"
        since: "La original",
      },
      {
        id: "san-aurelio", name: "San Aurelio",
        address: "Av. San Aurelio entre 2do y 3er anillo", // [BIO] + [P-SA]
        plus: "5RXM+58, Santa Cruz de la Sierra", // [LT]
        maps: "https://www.google.com/maps/search/?api=1&query=5RXM%2B58%20Santa%20Cruz%20de%20la%20Sierra",
        whatsapp: "59176995889", // [LT] wa.link/cfodpz
        // [BIO] "Ma-Do 18:00-22:45" — per-day hours for this branch not published separately (confirm with owner)
        hours: { 2: ["18:00", "22:45"], 3: ["18:00", "22:45"], 4: ["18:00", "22:45"],
                 5: ["18:00", "22:45"], 6: ["18:00", "22:45"], 0: ["18:00", "22:45"] },
        since: "Nueva · dic 2026", // [P-SA] opened 2026-12-05
      },
    ],

    facts: [
      "BIGUER es una smash burger de Santa Cruz de la Sierra. Su lema: \"No vendemos hamburguesas, hacemos BIGUERS\".",
      "BIGUER cumplió 6 años en diciembre de 2026.", // [P-6]
      "Tiene dos sucursales: Santos Dumont (5to y 6to anillo) y San Aurelio (2do y 3er anillo, abierta el 5 de diciembre de 2026).",
      "Abre de martes a domingo desde las 18:00. Los lunes está cerrado.",
      "Cualquier Biguer se convierte en combo por Bs 20 más: incluye papas y bebida.",
      "Todas las Biguers vienen en Simple o Doble, excepto la Clásica Kids que es solo Simple.",
      "El primer día de la sucursal San Aurelio se vendieron 250 Cheese Bacon.", // [P-250]
      "No hay información de alérgenos publicada: hay que consultarla con la sucursal.",
    ],

    story: {
      eyebrow: "The Biguer Way™",
      title: "6 años haciendo BIGUERS",
      paragraphs: [
        "No vendemos hamburguesas, hacemos BIGUERS. Carne smasheada en la plancha hasta que la costra cruje, queso que se derrite por los bordes y pan artesanal brioche.", // [BIO] + [MENU]
        "En diciembre festejamos 6 años abriendo nuestra segunda casa en la San Aurelio. El primer día se fueron 250 Cheese Bacon. ¡Gracias a todos!", // [P-6] [P-250]
      ],
      timeline: [
        { year: "2020", text: "Nace BIGUER en Santa Cruz" }, // derived: 6 years in Dec 2026 [P-6]
        { year: "Av. Santos Dumont", text: "Nuestra primera casa, entre 5to y 6to anillo" }, // [P-DIR]
        { year: "Dic 2026", text: "Segunda sucursal en la San Aurelio · 250 Cheese Bacon el primer día" }, // [P-SA] [P-250]
      ],
    },

    stats: [
      { n: 6, unit: "años", label: "haciendo Biguers" },     // [P-6]
      { n: 2, unit: "casas", label: "en Santa Cruz" },        // [BIO]
      { n: 250, unit: "Cheese Bacon", label: "el primer día en la San Aurelio" }, // [P-250]
    ],

    // Recent posts (links only; Instagram media is not downloaded because the CDN blocks it).
    feed: [
      { url: "https://www.instagram.com/p/Dg0CPMxCIQI/", alt: "250 Cheese Bacon el primer día", img: "cheese-bacon" },
      { url: "https://www.instagram.com/p/DgqE3uXAY6V/", alt: "6 años de BIGUER", img: "tommy" },
      { url: "https://www.instagram.com/p/Dgkaq_Hm3Xa/", alt: "Nueva sucursal San Aurelio", img: "big-pina" },
      { url: "https://www.instagram.com/p/DglejOpNy-P/", alt: "Una BIGUER nunca falla", img: "crispy" },
    ],
  };

  /* ---------- catalog: flat id → item, shared by site, assistant and DB seed ---------- */
  BRAND.catalog = function catalog() {
    const out = {};
    const up = BRAND.comboUpgrade.price;
    BRAND.menu.forEach((cat) => {
      cat.items.forEach((it) => {
        ["s", "d"].forEach((sz) => {
          if (it[sz] == null) return;
          const base = { cat: cat.id, size: BRAND.sizes[sz], parent: it.id, img: it.img, veg: false, hot: !!it.hot };
          out[`${it.id}-${sz}`] = Object.assign({ id: `${it.id}-${sz}`, name: `${it.name} ${BRAND.sizes[sz]}`, price: it[sz], kind: "main", desc: it.desc }, base);
          out[`${it.id}-${sz}-combo`] = Object.assign({ id: `${it.id}-${sz}-combo`, name: `Combo ${it.name} ${BRAND.sizes[sz]}`, price: it[sz] + up, kind: "combo",
            desc: `${it.desc} + ${BRAND.comboUpgrade.includes}.` }, base);
        });
      });
    });
    BRAND.sides.forEach((x) => { out[x.id] = { id: x.id, name: x.name, price: x.price, kind: "side", cat: "sides", desc: x.desc, img: x.img }; });
    BRAND.drinks.forEach((x) => { out[x.id] = { id: x.id, name: x.name, price: x.price, kind: "drink", cat: "drinks", desc: "" }; });
    BRAND.extras.forEach((x) => { out[x.id] = { id: x.id, name: x.name, price: x.price, kind: "extra", cat: "extras", desc: "" }; });
    return out;
  };

  /* ---------- hours helpers (restaurant timezone) ---------- */
  BRAND.nowLocal = function (date) {
    const d = date || new Date();
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: BRAND.config.timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false,
      year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
    const g = (t) => (parts.find((p) => p.type === t) || {}).value;
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(g("weekday"));
    const h = +g("hour") % 24, m = +g("minute");
    return { day: wd, minutes: h * 60 + m, hhmm: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, date: `${g("year")}-${g("month")}-${g("day")}` };
  };
  const toMin = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  BRAND.toMin = toMin;
  const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  BRAND.DAYS = DAYS;

  /** status of a branch: { open, closingSoon, label, opensAt, closesAt, nextDay } */
  BRAND.branchStatus = function (branch, date) {
    const now = BRAND.nowLocal(date);
    const today = branch.hours[now.day];
    if (today) {
      const o = toMin(today[0]), c = toMin(today[1]);
      if (now.minutes >= o && now.minutes < c) {
        const soon = c - now.minutes <= 30;
        return { open: true, closingSoon: soon, closesAt: today[1], label: soon ? `Cierra a las ${today[1]}` : `Abierto hasta las ${today[1]}` };
      }
      if (now.minutes < o) return { open: false, opensAt: today[0], today: true, label: `Abre hoy a las ${today[0]}` };
    }
    for (let i = 1; i <= 7; i++) {
      const d = (now.day + i) % 7;
      if (branch.hours[d]) {
        return { open: false, opensAt: branch.hours[d][0], nextDay: d,
          label: i === 1 ? `Vuelve mañana a las ${branch.hours[d][0]}` : `Abre el ${DAYS[d]} a las ${branch.hours[d][0]}` };
      }
    }
    return { open: false, label: "Cerrado" };
  };

  BRAND.money = (n) => `Bs ${Number(n).toLocaleString("es-BO", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

  if (typeof module === "object" && module.exports) module.exports = BRAND;
  else root.BIGUER = BRAND;
})(typeof self !== "undefined" ? self : this);
