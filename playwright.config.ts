import { defineConfig } from "@playwright/test";

/** Drives the real built app in Chrome, on a throwaway database. Run `npm run build` first. */
const PORT = 3210;
export default defineConfig({
  testDir: "e2e", outputDir: "test-results", fullyParallel: true, workers: 4, retries: 0, timeout: 45_000, reporter: "line",
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome", viewport: { width: 360, height: 740 }, hasTouch: true, timezoneId: "Asia/Kolkata", locale: "en-IN", trace: "retain-on-failure", actionTimeout: 10_000 },
  webServer: {
    command: `node e2e/clean.mjs && npx next start -p ${PORT} -H localhost`, url: `http://localhost:${PORT}/api/ping`, timeout: 60_000, reuseExistingServer: false,
    env: { FICKLE_DATA_DIR: ".data/e2e", DATABASE_URL: "" },
  },
});
