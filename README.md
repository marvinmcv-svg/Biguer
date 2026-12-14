# BIGUER · sitio web, BigIA y backoffice

*"No vendemos hamburguesas, hacemos BIGUERS."* Smash burgers en Santa Cruz de la Sierra, Bolivia.

Este repo tiene todo lo de BIGUER:

| Qué | Dónde |
|---|---|
| Sitio público (menú, combos, pedido por WhatsApp en 4 pasos, sucursales, historia) | `/` → `index.html`, `css/`, `js/` |
| **BigIA**, el asistente de pedidos (texto y voz) | `api/bigia.js` + `api/_*.js` |
| **Seguí tu Biguer**, la página pública de seguimiento | `/seguimiento/?t=<token>` |
| **Backoffice** para el equipo (pedidos en vivo, clientes, agotados, reportes…) | `/admin` |
| Base de datos (Supabase / Postgres) | `supabase/migrations/` |

Todo dato del negocio sale de fuentes públicas de BIGUER (Instagram @biguer.scz, su Linktree y el PDF del menú). Cada dato lleva su fuente en un comentario dentro de `js/data.js`. Ninguna imagen es generada por IA: son los recortes del menú oficial y fotos de su Linktree, descargadas a `assets/`.

---

## Stack

- **Sitio**: HTML + CSS + JavaScript sin framework y sin build. Fuentes Anton + DM Sans.
- **Asistente**: una función serverless de Vercel (`api/bigia.js`) con el SDK oficial de Anthropic. Respuestas en streaming (NDJSON).
- **Backend**: Supabase (Postgres + Auth + Realtime). Toda la lógica de dinero y estados está en la base (RPCs con `security definer` y row-level security).
- **Deploy**: Vercel (archivos estáticos + `api/`).

## Dirección de arte (referencias Mobbin)

El homepage "Smash Showroom" se armó a partir de estas referencias de Mobbin (adaptadas, no copiadas):

| Sección | Referencia | Qué tomamos |
|---|---|---|
| Hero | [Eat Hungry Tiger](https://mobbin.com/sites/sections/0a65ae4c-404c-4d2d-bc70-bef248345510) | Palabra gigante de borde a borde entre reglas punteadas, botones píldora |
| Hero (selector) | MANA (búsqueda "food brand product showcase") | Una Biguer al centro, flechas + nombre en píldora, el color de la página cambia por Biguer |
| Hero (sello) | [Monte](https://mobbin.com/sites/sections/2f083c6a-8cf1-40af-823b-bee1ce8f419a) | Sello circular giratorio, datos en vivo en las esquinas |
| Manifiesto | [Oatly](https://mobbin.com/sites/sections/cac3b53a-8f30-4dfa-9627-7285c9cba0d6) | Muro de tipografía con stickers volando |
| Menú | Yellowbird / Graza | Grilla con bordes, píldoras de etiqueta, sombra dura en los CTA |
| Papas, bebidas, extras | [Monte](https://mobbin.com/sites/sections/9cea9d4c-5557-44cf-97e4-41d7d086df12) · [Corgi](https://mobbin.com/sites/sections/9df7bc10-f0b2-4ad1-99b1-2dbab807ab6b) | Pizarra tipográfica con precios alineados |
| Sucursales | [Craft Agency](https://mobbin.com/sites/sections/b9f10246-c8f9-47a1-9b5b-777dd981534e) | Nombres gigantes apilados, el activo sólido |
| Historia | [Eat Hungry Tiger](https://mobbin.com/sites/sections/2331ed49-dec3-4209-aef8-dae217fa3578) | Foto a media pantalla + panel oscuro con titular fuerte |
| Footer | [Waka Waka](https://mobbin.com/sites/sections/98fd09b2-7134-404b-a9df-d6d91c49ec54) · [KOBU](https://mobbin.com/sites/sections/92720ac4-a34f-4460-854c-ba4c969c697e) | La marca de borde a borde como cierre |

Todas las fotos son del propio BIGUER; los colores por Biguer en el hero son decisión de diseño (paleta de la marca).

## Correrlo localmente

```bash
npm install
```

```bash
npm test
npm run e2e        # Playwright end to end: desktop, Pixel 7 y teléfono de 360px (capturas en e2e-shots/)
```

```bash
npx vercel dev
```

Sin `ANTHROPIC_API_KEY` el sitio funciona igual: el chat muestra "BigIA se está preparando 🛠️" con botones al menú y a WhatsApp. Sin Supabase, el pedido igual se abre en WhatsApp de la sucursal (nunca se pierde un pedido).

---

## Deploy en Cloudflare (Workers + Static Assets)

El sitio se publica como un Worker `biguer`: los archivos estáticos se sirven tal cual (copiados a `.cf-public/` al construir) y `src/worker.mjs` atiende `/api/bigia` reutilizando `api/bigia.js`.

```bash
npm install
cf auth login          # aprobación en el navegador, sin API token
cf deploy
```

Sin `ANTHROPIC_API_KEY` el sitio funciona igual y BigIA muestra "se está preparando". Para activarla, el dueño carga el secreto directamente en Cloudflare (Workers → biguer → Settings → Variables and Secrets) o con `npx wrangler secret put ANTHROPIC_API_KEY --name biguer`. Nunca va en el código.

## Variables de entorno (Vercel → Project → Settings → Environment Variables)

| Variable | Para qué | ¿Obligatoria? |
|---|---|---|
| `ANTHROPIC_API_KEY` | Clave de Claude para BigIA | Sí, para activar BigIA |
| `BIGIA_MODEL` | Modelo del chat de texto (por defecto `claude-sonnet-5-5`) | No |
| `BIGIA_VOICE_MODEL` | Modelo del modo voz (por defecto `claude-haiku-5-5`, más rápido) | No |
| `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` | Si no querés ponerlos en `js/config.js`, BigIA los toma de acá | No |
| `SITE_URL` | URL pública para los links de seguimiento | No |

**Ninguna clave secreta va en el código.** La clave *publishable* de Supabase sí es pública por diseño (RLS limita lo que puede hacer) y va en `js/config.js`. La clave *service-role* no se usa nunca en este proyecto.

Después de agregar variables, hacé **Redeploy** en Vercel.

---

## BigIA (el asistente)

- Habla como BIGUER: voseo cruceño, Bs, horario de La Paz (`America/La_Paz`).
- **El modelo nunca hace cuentas.** Todos los precios, totales, combos y horarios salen de herramientas deterministas (`api/_tools.js`) que leen `js/data.js`. Si Supabase está conectado, la base vuelve a calcular el precio con `menu_items`.
- **Confirmación en el servidor.** Un pedido solo se envía si el cliente respondió un "sí" claro al resumen, y el carrito no cambió desde ese resumen (token). Si dice "sí, pero sin cebolla", no se envía.
- Para recoger, delivery o venir en grupo. Delivery: el cliente escribe su dirección y referencia o comparte su ubicación (link de Google Maps en el WhatsApp); el costo de envío **no se publica**: la sucursal lo confirma por WhatsApp antes de preparar (`config.delivery` / `config.deliveryNote` en `js/data.js`).
- Modo voz con el navegador (Web Speech API, sin servicios extra): pulsar para hablar o manos libres.
- Si Claude rechaza una consulta por seguridad, BigIA deriva a una persona por WhatsApp.

### Eventos del stream (`POST /api/bigia`, una línea JSON por evento)

`text` · `cart` · `options` · `readback` (resumen para confirmar) · `order` (código + link de WhatsApp + seguimiento) · `track` · `handoff` · `location` · `state` · `error`.

### Enseñarle palabras nuevas

Cada vez que BigIA no entiende algo, registra una línea `{"evt":"bigia_miss", ...}` en los logs de Vercel. Para enseñarle:

1. Agregá la palabra a `SYNONYMS` en `api/_tools.js` (ej. `"hamburgesa": "biguer"`).
2. Agregá un caso en `tests/tools.test.js`.
3. `npm test` y deploy.

---

## Pedido por WhatsApp (sitio)

El funnel de 4 pasos (`js/app.js`) arma el mensaje y abre el WhatsApp **de la sucursal elegida**:

| Sucursal | WhatsApp | Fuente |
|---|---|---|
| Santos Dumont (entre 5to y 6to anillo, B/El Deber calle 3) | +591 75345585 | Linktree (wa.link/onl1tk) |
| San Aurelio (entre 2do y 3er anillo) | +591 76995889 | Linktree (wa.link/cfodpz) |

Con Supabase conectado, antes de abrir WhatsApp el pedido se registra (`place_order`), el mensaje incluye el código `BG-XXXXX` y el link de **Seguí tu Biguer**. Si la base no responde en 6 s, se abre WhatsApp igual.

---

## Backend (Supabase)

### Instalar

1. Creá un proyecto en Supabase (región más cercana: **São Paulo, `sa-east-1`**).
2. En **SQL Editor**, corré en orden: `supabase/migrations/001_core_schema.sql`, `002_ops_security_rpcs.sql`, `003_rpcs.sql`.
3. Generá y corré el seed (sucursales + menú desde `data.js`):
   ```bash
   node scripts/seed-sql.js > supabase/seed.sql
   ```
   y pegá `supabase/seed.sql` en el SQL Editor.
4. Primer dueño: **Authentication → Users → Add user** (correo + contraseña), y después en SQL Editor:
   ```sql
   insert into public.staff (user_id, full_name, email, role)
   select id, 'Dueño BIGUER', email, 'owner' from auth.users where email = 'TU_CORREO';
   ```
   Al resto del equipo lo creás desde `/admin` → Equipo.
5. Copiá la **Project URL** y la **publishable key** en `js/config.js`.
6. Configuración recomendada del dashboard:
   - Authentication → Sign In / Providers → **apagar "Allow new users to sign up"**.
   - Authentication → **activar leaked-password protection**.
   - Correr **Advisors → Security** y **Performance** y resolver cada aviso.

### Esquema

`stores`, `menu_items`, `store_item_availability` (agotados), `staff`, `customers`, `customer_addresses`, `orders`, `order_items`, `order_events` (línea de tiempo), `audit_log`, `store_daily_counters`, `cancel_reasons`.

Estados del pedido: `new → confirmed → preparing → on_grill (en plancha) → ready → [out_for_delivery] → delivered`, o `cancelled`.

### Seguridad

- **RLS en todas las tablas.** El público (clave publishable) solo puede leer sucursales, menú, agotados y motivos de cancelación, y llamar a `place_order` y `track_order`. No puede leer pedidos ni clientes.
- `place_order` **recalcula los precios** desde `menu_items` (lo que mande el cliente se ignora), es **idempotente** (`client_ref`), rechaza sucursal pausada, productos agotados, teléfonos inválidos, clientes bloqueados y más de 5 pedidos del mismo número en 10 minutos.
- `track_order` devuelve solo el primer nombre: **nunca teléfono ni dirección**.
- Estados y precios **solo cambian por RPC** (`set_order_status`). El equipo puede editar pago, repartidor, notas, envío y descuento.
- Cada cambio de sucursal, menú, agotados, equipo y pedidos queda en `audit_log`.

### Roles

| Rol | Puede |
|---|---|
| Dueño | Todo, incluido crear otros dueños |
| Administrador | Todo menos tocar dueños |
| Encargado | Su sucursal: pedidos, clientes, horario y pausa, agotados, reportes; cancelar en cualquier etapa y volver estados atrás |
| Caja | Pedidos y pedidos manuales, clientes, agotados, reportes; no cancela pedidos ya en cocina |
| Cocina | Solo mueve pedidos de Confirmado a Listo; agotados |
| Repartidor | Solo "En camino" y "Entregado" |

### Probar la base localmente

Con Postgres 16 local (sin Supabase), `supabase/tests/00_local_auth_stub.sql` simula lo mínimo de Supabase y `10_guards.sql` prueba los guardas (precio inyectado ignorado → Bs 116, idempotencia, agotado, pausa, límite por número, roles de cocina/caja, aislamiento por sucursal, auditoría). Nunca corras el stub en un proyecto real.

### Precios sincronizados ⚠️

El **sitio muestra** los precios de `js/data.js`; la **base cobra** los de `menu_items`. Cuando cambie un precio, actualizá los dos: editalo en `/admin` → Menú **y** en `js/data.js` (o editá `data.js`, regenerá el seed y correlo de nuevo).

---

## Backoffice (`/admin`)

Para celular, tablet de cocina y compu. Entrás con correo y contraseña.

- **Hoy**: ventas, pedidos, ticket promedio, cancelados, pedidos en curso y estado de cada sucursal.
- **Pedidos**: tablero en vivo por estado, timer por color (verde < 10′, ámbar < 20′, rojo), un botón grande para el siguiente estado, **pitido** con cada pedido nuevo (tocá la pantalla una vez para habilitar el sonido), aviso en la pestaña y notificación del escritorio.
- **Nuevo pedido**: carga rápida de pedidos por teléfono, mostrador o WhatsApp; busca al cliente por número.
- **Clientes**: segmentos (VIP, frecuente, en riesgo, nuevo, ocasional, perdido), ficha editable, exportar CSV.
- **Sucursales**: horario, **pausar pedidos** 15/30/60 min o hasta reanudar, tiempo de preparación.
- **Agotados**: marcar un producto agotado en una sucursal; se bloquea al instante en la web y en BigIA.
- **Menú**, **Reportes** (metas de tiempos, gráficos, top productos, CSV), **Equipo**, **Auditoría**, **Mi cuenta**.

---

## Actualizar contenido

Todo lo que se ve en el sitio está en `js/data.js`: menú y precios, sucursales y horarios, textos de historia, promos. Cada dato tiene su fuente al lado. Si cambiás algo que también vive en la base (precios, horarios, WhatsApp), actualizalo en `/admin` también.

## Datos que necesita confirmar el dueño

Estos datos no están publicados en ninguna fuente pública de BIGUER, así que el sitio no los inventa:

1. **Delivery** (ya activado): ¿zonas y costo de envío? Hoy el sitio y BigIA dicen que el costo se confirma por WhatsApp; si nos pasan una tabla de zonas, se muestra en el paso 3.
2. **Horario de San Aurelio por día** (se usó el de la bio: martes a domingo 18:00–22:45).
3. **Medios de pago** aceptados (efectivo, QR, tarjeta…).
4. **Alérgenos** de cada Biguer.
5. **Links de TikTok y Facebook** (el Linktree los muestra pero no se pudieron resolver).
6. **Tamaño de la bebida del combo** y qué bebidas entran.
7. **Videos/reels** propios para el hero (Instagram no permite descargarlos sin acceso del dueño).
8. **Año exacto de fundación** (las publicaciones dicen "6 años").
9. **Promos semanales o del mes**, si las hay (hoy no se muestran promos inventadas).
10. **Apps de delivery** que usan (PedidosYa, Yango…), para sumarlas como canal.

## Próximas etapas (no incluidas)

Pagos en el chat o el sitio (QR, link de tarjeta) · mapa del repartidor en vivo · bot de WhatsApp Business · puntos/recompensas y cuentas de cliente · agente telefónico · integración con POS y facturación · notificaciones push · inventario · armador de Biguer a medida.
