// Build for Cloudflare Workers: the site's static files are copied verbatim into .cf-public (Vite publicDir),
// the Worker (src/worker.mjs) handles /api/bigia. Nothing in the static site is bundled or rewritten.
import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { cpSync, rmSync, mkdirSync, writeFileSync } from "node:fs";

const OUT = ".cf-public";
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT);
for (const p of ["index.html", "css", "js", "assets", "admin", "seguimiento", "favicon.ico", "apple-touch-icon.png", "site.webmanifest"]) cpSync(p, `${OUT}/${p}`, { recursive: true });
writeFileSync(`${OUT}/_headers`, "/assets/*\n  Cache-Control: public, max-age=604800\n/admin/*\n  X-Robots-Tag: noindex\n");

export default defineConfig({
  publicDir: OUT,
  plugins: [cloudflare()],
  build: { commonjsOptions: { include: [/node_modules/, /api\//, /js\//], transformMixedEsModules: true } },
  environments: { client: { build: { rollupOptions: { input: "src/client-stub.js" } } } },
});
