import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "biguer",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "./src/worker.mjs",
    env: { ASSETS: bindings.assets() },
    assets: { htmlHandling: "auto-trailing-slash", runWorkerFirst: ["/api/*"] },
  },
});
