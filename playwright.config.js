// End-to-end tests: `npm run e2e` builds the Cloudflare Worker and runs it locally (vite preview, workerd).
// Set E2E_BASE_URL to test a deployed site instead, e.g. E2E_BASE_URL=https://biguer.marvinmcv.workers.dev npm run e2e
const { defineConfig, devices } = require("@playwright/test");
const PORT = 8790;
const external = process.env.E2E_BASE_URL;

module.exports = defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: external || `http://127.0.0.1:${PORT}`,
    trace: "off",
    locale: "es-BO",
    timezoneId: "America/La_Paz",
    geolocation: { latitude: -17.7615, longitude: -63.1955 },
    permissions: ["geolocation"],
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "small-phone", use: { ...devices["Pixel 7"], viewport: { width: 360, height: 740 } } },
  ],
  webServer: external ? undefined : {
    command: `cf build && npx vite preview --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/`,
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
  },
});
