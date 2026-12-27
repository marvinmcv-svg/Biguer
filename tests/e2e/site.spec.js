// BIGUER end to end: homepage look & feel, menu, cart, and the full WhatsApp sales funnel
// (pickup, delivery, group) on desktop and phones. Runs against the real Worker build.
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const SHOTS = "e2e-shots";
fs.mkdirSync(SHOTS, { recursive: true });

const shot = async (page, info, name, full = false) => { await page.waitForTimeout(650); return page.screenshot({ path: `${SHOTS}/${info.project.name}-${name}.png`, fullPage: full, animations: "disabled" }); };
const isPhone = (info) => info.project.name !== "desktop";

test.beforeEach(async ({ page }, info) => {
  info.errors = [];
  page.on("pageerror", (e) => info.errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.g|Failed to load resource/.test(m.text())) info.errors.push(`console: ${m.text()}`); });
  // Capture the WhatsApp hand-off instead of opening a real tab.
  await page.addInitScript(() => { window.__wa = []; window.open = (u) => { window.__wa.push(String(u)); return null; }; });
});
test.afterEach(async ({}, info) => { expect(info.errors, info.errors.join("\n")).toEqual([]); });

async function noOverflow(page) {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: document.documentElement.clientWidth }));
  expect(r.sw, "horizontal overflow").toBeLessThanOrEqual(r.w);
}
async function waText(page) {
  await expect.poll(() => page.evaluate(() => window.__wa.length)).toBeGreaterThan(0);
  const url = await page.evaluate(() => window.__wa[window.__wa.length - 1]);
  expect(url).toMatch(/^https:\/\/wa\.me\/591\d{8}\?text=/);
  return { to: url.match(/wa\.me\/(\d+)/)[1], text: decodeURIComponent(url.split("text=")[1]) };
}
const next = (page) => page.locator("#fNext").click();

test("homepage: hero, sections and layout look right", async ({ page }, info) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/BIGUER/);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("#heroName")).toHaveText("Cheese Bacon");
  // the giant BIGUERS word fits the screen edge to edge
  const g = await page.locator("#heroGiant").boundingBox();
  const vw = page.viewportSize().width;
  expect(g.x).toBeGreaterThanOrEqual(0); expect(g.x + g.width).toBeLessThanOrEqual(vw + 1); expect(g.width).toBeGreaterThan(vw * .8);
  // price + CTA visible without scrolling
  await expect(page.locator("#heroAdd")).toBeInViewport();
  await noOverflow(page);
  await shot(page, info, "01-hero");
  await page.locator("#nextSlide").click();
  await expect(page.locator("#heroName")).toHaveText("Tommy");
  await expect(page.locator(".hero")).toHaveCSS("background-color", "rgb(43, 26, 16)");
  await page.locator('#dots [aria-label="Suiza"]').click();
  await expect(page.locator("#heroName")).toHaveText("Suiza");
  for (const id of ["biguers", "combo", "extras", "pedido", "sucursales", "historia", "ftr"]) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    await expect(page.locator(`#${id}`)).toBeVisible();
  }
  await page.waitForTimeout(400);
  await noOverflow(page);
  await shot(page, info, "02-full", true);
});

test("menu: size, combo and cart drawer", async ({ page }, info) => {
  await page.goto("/");
  await page.locator("#biguers").scrollIntoViewIfNeeded();
  const card = page.locator('.card[data-id="crispy"]');
  await expect(card.locator(".price")).toContainText("42");
  await page.locator('#sizeSeg [data-size="d"]').click();
  await expect(card.locator(".price")).toContainText("52");
  await card.locator(".card__combo").click();
  await expect(card.locator(".price")).toContainText("72");
  await card.locator(".plus").click();
  await expect(page.locator("#toast")).toContainText("Combo Crispy Doble en tu pedido");
  await page.locator('#drinkChips [data-add="sprite"]').click();
  await page.locator("#cartOpen").click();
  const drawer = page.locator("#drawer");
  await expect(drawer).toBeVisible();
  await expect(page.locator("#cartTotal")).toHaveText("Bs 84");
  await drawer.locator('[data-inc="sprite"]').click();
  await expect(page.locator("#cartTotal")).toHaveText("Bs 96");
  await shot(page, info, "03-cart");
  await drawer.locator('[data-dec="sprite"]').click();
  await drawer.locator('[data-dec="sprite"]').click();
  await expect(page.locator("#cartTotal")).toHaveText("Bs 72");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
});

test("combo builder: burger, size and drink go into the WhatsApp order", async ({ page }, info) => {
  await page.goto("/");
  await page.locator("#combo").scrollIntoViewIfNeeded();
  await expect(page.locator("#cbAdd")).toHaveText("Agregar combo · Bs 62");
  await page.locator('#cbBurgers [data-cb="crispy"]').click();
  await page.locator('#cbSize [data-cbsize="d"]').click();
  await page.locator('#cbDrinks [data-cbdrink="sprite"]').click();
  await expect(page.locator("#cbCanT")).toHaveText("SPRITE");
  await expect(page.locator("#cbAdd")).toHaveText("Agregar combo · Bs 72");
  await shot(page, info, "03b-combo");
  await page.locator("#cbAdd").click();
  await expect(page.locator("#toast")).toContainText("Combo Crispy Doble con Sprite");
  // kids has no Doble
  await page.locator('#cbBurgers [data-cb="clasica-kids"]').click();
  await expect(page.locator('#cbSize [data-cbsize="d"]')).toBeDisabled();
  await expect(page.locator("#cbAdd")).toHaveText("Agregar combo · Bs 40");
  await page.goto("/#pedido");
  await page.locator('[data-intent="pickup"]').click();
  await expect(page.locator(".mini-cart")).toContainText("Combo Crispy Doble (bebida: Sprite)");
  await next(page);
  await page.fill("#fName", "Ana"); await page.fill("#fPhone", "71234567");
  await next(page); await next(page);
  const wa = await waText(page);
  expect(wa.text).toContain("1× Combo Crispy Doble (bebida: Sprite) — Bs 72");
});

test("menu card opens the customise sheet with extras and sides", async ({ page }, info) => {
  await page.goto("/");
  await page.locator("#biguers").scrollIntoViewIfNeeded();
  await page.locator('.card[data-id="tommy"] [data-custom]').click();
  const sh = page.locator("#sheet");
  await expect(sh).toBeVisible();
  await expect(page.locator("#shT")).toHaveText("Tommy");
  await expect(page.locator("#shAdd")).toContainText("Bs 42");
  await sh.locator('[data-shx="x-tocino"][data-d="1"]').click();
  await sh.locator('[data-shx="x-cheddar"][data-d="1"]').click();
  await sh.locator('[data-shside="papas"]').click();
  await expect(page.locator("#shAdd")).toContainText("Bs 65");
  await page.locator('#shSize [data-shsize="d"]').click();
  await expect(page.locator("#shAdd")).toContainText("Bs 75");
  await shot(page, info, "03c-sheet");
  await page.locator("#shAdd").click();
  await expect(sh).toBeHidden();
  await expect(page.locator("#toast")).toContainText("Tommy Doble + 3 extras");
  await page.mouse.wheel(0, -400); await page.waitForTimeout(500);   // the header comes back on scroll up
  await page.locator("#cartOpen").click();
  await expect(page.locator("#cartTotal")).toHaveText("Bs 75");
  await page.keyboard.press("Escape");
  // Escape also closes the sheet
  await page.locator('.card[data-id="suiza"] [data-custom]').click();
  await expect(sh).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sh).toBeHidden();
});

test("Simple / Doble: hero switch, per-card switch and 'Hacela doble' in the cart", async ({ page }, info) => {
  await page.goto("/");
  // hero
  await expect(page.locator("#heroPrice")).toHaveText("42");
  await page.locator('#heroSz [data-hsz="d"]').click();
  await expect(page.locator("#heroPrice")).toHaveText("52");
  await shot(page, info, "01b-hero-doble");
  await page.locator("#heroAdd").click();
  await expect(page.locator("#toast")).toContainText("Cheese Bacon Doble");
  // menu card: only that card changes
  await page.locator("#biguers").scrollIntoViewIfNeeded();
  await page.locator('.card[data-id="crispy"] [data-csz="d"]').click();
  await expect(page.locator('.card[data-id="crispy"] .price')).toContainText("52");
  await expect(page.locator('.card[data-id="suiza"] .price')).toContainText("42");
  await expect(page.locator('.card[data-id="clasica-kids"] .card__sz')).toHaveText("Solo Simple");
  await page.locator('.card[data-id="suiza"] .plus').click();          // Suiza Simple
  // cart upsell turns the Simple into a Doble
  await page.mouse.wheel(0, -400); await page.waitForTimeout(500);
  await page.locator("#cartOpen").click();
  await expect(page.locator("#cartTotal")).toHaveText("Bs 94");
  await page.locator('[data-dbl="suiza-s"]').click();
  await expect(page.locator("#cartTotal")).toHaveText("Bs 104");
  await expect(page.locator("#cartBody")).toContainText("Suiza Doble");
  await expect(page.locator('[data-dbl]')).toHaveCount(0);
});

test("funnel: pickup order from hero to WhatsApp", async ({ page }, info) => {
  await page.goto("/");
  await page.locator("#heroAdd").click();               // Cheese Bacon Simple, Bs 42
  await page.locator("#cartOpen").click();
  await page.locator("#cartGo").click();                 // → step 2 (pickup)
  await expect(page.locator('.step[data-step="2"]')).toBeVisible();
  await expect(page.locator("#fTot")).toContainText("Bs 42");
  await expect(page.locator(".nudge")).toContainText("¿Le sumás papas?");
  await page.locator('.nudge [data-add="papas"]').click();
  await expect(page.locator("#fTot")).toContainText("Bs 54");
  await shot(page, info, "04-pickup-step2");
  await next(page);
  await expect(page.locator('.step[data-step="3"]')).toBeVisible();
  await expect(page.locator("#addrField")).toBeHidden();
  await next(page);
  await expect(page.locator("#fMsg")).toHaveText("¿Cómo te llamás?");
  await page.fill("#fName", "Ana");
  await page.fill("#fPhone", "12345");
  await next(page);
  await expect(page.locator("#fMsg")).toContainText("8 dígitos");
  await page.fill("#fPhone", "71234567");
  await page.selectOption("#fBranch", "san-aurelio");
  await page.fill("#fNote", "Sin pepinillo");
  await shot(page, info, "05-pickup-step3");
  await next(page);
  await expect(page.locator(".receipt")).toContainText("Para recoger · San Aurelio");
  await expect(page.locator(".receipt")).toContainText("Bs 54");
  await expect(page.locator("#fNext")).toHaveText("Enviar por WhatsApp →");
  await next(page);
  const wa = await waText(page);
  expect(wa.to).toBe("59176995889");
  expect(wa.text).toContain("para recoger en San Aurelio");
  expect(wa.text).toContain("1× Cheese Bacon Simple — Bs 42");
  expect(wa.text).toContain("1× Papas fritas — Bs 12");
  expect(wa.text).toContain("*Total: Bs 54*");
  expect(wa.text).toContain("👤 Ana");
  expect(wa.text).toContain("+591 71234567");
  expect(wa.text).not.toContain("envío");
  await expect(page.locator(".success")).toContainText("lista para recoger");
  await expect(page.locator("[data-wa-final]")).toHaveAttribute("href", /wa\.me\/59176995889/);
  await expect(page.locator("#cartCount")).toBeHidden();
  await shot(page, info, "06-pickup-done");
  const saved = await page.evaluate(() => [JSON.parse(localStorage.biguer_me), JSON.parse(localStorage.biguer_history).length]);
  expect(saved[0]).toMatchObject({ name: "Ana", phone: "71234567" });
  expect(saved[1]).toBe(1);
  await page.locator("[data-new-order]").click();
  await expect(page.locator('.step[data-step="1"]')).toBeVisible();
});

test("funnel: delivery order with location and address", async ({ page }, info) => {
  await page.goto("/");
  // hero order bar → Delivery
  await page.locator('#obSeg [data-ob="delivery"]').click();
  await page.locator("#orderbox button[type=submit]").click();
  await expect(page.locator('.step[data-step="2"]')).toBeVisible();
  await next(page);
  await expect(page.locator("#fMsg")).toContainText("al menos una Biguer");
  await page.locator('.picker [data-add="tommy-d-combo"]').click();
  await expect(page.locator(".mini-cart")).toContainText("Combo Tommy Doble");
  await expect(page.locator("#fTot")).toContainText("Bs 72");
  await expect(page.locator("#fTot")).toContainText("+ envío");
  await next(page);
  await expect(page.locator("#addrField")).toBeVisible();
  await expect(page.locator('label[for="fBranch"]')).toHaveText("¿Desde qué sucursal te la enviamos?");
  await expect(page.locator("#fShipNote")).toContainText("depende de tu zona");
  await page.fill("#fName", "Luis");
  await page.fill("#fPhone", "69876543");
  await next(page);
  await expect(page.locator("#fMsg")).toContainText("¿A dónde te la llevamos?");
  await page.locator("#fLoc").click();
  await expect(page.locator("#fLocSt")).toContainText("Ubicación lista");
  await page.fill("#fAddr", "Av. Beni, 3er anillo");
  await page.fill("#fRef", "Portón negro");
  await shot(page, info, "07-delivery-step3");
  await next(page);
  const r = page.locator(".receipt");
  await expect(r).toContainText("Delivery · Santos Dumont");
  await expect(r).toContainText("Av. Beni, 3er anillo · Portón negro");
  await expect(r).toContainText("la sucursal te lo confirma por WhatsApp");
  await shot(page, info, "08-delivery-review");
  await next(page);
  const wa = await waText(page);
  expect(wa.to).toBe("59175345585");
  expect(wa.text).toContain("con delivery en Santos Dumont");
  expect(wa.text).toContain("1× Combo Tommy Doble — Bs 72");
  expect(wa.text).toContain("*Total: Bs 72* + envío (por confirmar)");
  expect(wa.text).toContain("📍 Av. Beni, 3er anillo (Portón negro)");
  expect(wa.text).toMatch(/📌 https:\/\/maps\.google\.com\/\?q=-17\.7615\d*,-63\.1955/);
  expect(wa.text).toContain("¿Cuánto sale el envío a mi zona?");
  await expect(page.locator(".success")).toContainText("costo del envío");
  await shot(page, info, "09-delivery-done");
  // returning customer: details are remembered
  await page.reload();
  await page.locator('#obSeg [data-ob="delivery"]').click();
  await page.locator("#orderbox button[type=submit]").click();
  await page.locator('.picker [data-add="papas"]').click();
  await next(page);
  await expect(page.locator("#fName")).toHaveValue("Luis");
  await expect(page.locator("#fAddr")).toHaveValue("Av. Beni, 3er anillo");
});

test("funnel: group / table request", async ({ page }) => {
  await page.goto("/#pedido");
  await page.locator('[data-intent="table"]').click();
  await next(page);
  await expect(page.locator("#fMsg")).toContainText("fecha");
  await page.fill("#evDate", "2026-12-24");
  await page.fill("#evPeople", "12");
  await page.fill("#evWhy", "Cumple");
  await next(page);
  await page.fill("#fName", "Caro"); await page.fill("#fPhone", "77711122");
  await next(page);
  await next(page);
  const wa = await waText(page);
  expect(wa.text).toContain("para venir en grupo");
  expect(wa.text).toContain("📅 2026-12-24 · 12 personas · Cumple");
});

test("branches, BigIA fallback and order tracking", async ({ page }, info) => {
  await page.goto("/");
  await page.locator("#sucursales").scrollIntoViewIfNeeded();
  // both branches side by side, each with its own week of hours
  await expect(page.locator(".bcard")).toHaveCount(2);
  await expect(page.locator('.bcard[data-b="san-aurelio"]')).toContainText("Av. San Aurelio");
  await expect(page.locator('.bcard[data-b="santos-dumont"]')).toContainText("Av. Santos Dumont");
  await expect(page.locator('.bcard[data-b="san-aurelio"] .hours li')).toHaveCount(7);
  await expect(page.locator("#clock")).toContainText("Hoy");
  await shot(page, info, "10-branches");
  await page.locator('.bcard [data-pick-branch="san-aurelio"]').click();
  await expect(page.locator("#fBranch")).toHaveValue("san-aurelio");
  // BigIA without an AI key: friendly fallback, never a dead end
  await page.evaluate(() => document.querySelector("[data-open-chat]").click());
  await expect(page.locator("#chat")).toBeVisible();
  await page.fill("#chatText", "Quiero una Cheese Bacon doble");
  await page.press("#chatText", "Enter");
  await expect(page.locator("#chatLog")).toContainText(/preparando|Se cortó/);
  await expect(page.locator('#chatLog a[href="#pedido"]').last()).toBeVisible();
  await shot(page, info, "11-bigia");
  await page.goto("/seguimiento/?t=00000000-0000-4000-8000-000000000000");
  await expect(page.locator("body")).toContainText(/No encontramos|no está disponible|Seguí tu Biguer/);
});
