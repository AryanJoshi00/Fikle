import { defineConfig, devices, type PlaywrightTestConfig } from "@playwright/test";

/** GitHub's computers are several times slower than a laptop, so they get fewer tests at once and more time for each. What is tested stays the same. */
const slow = Boolean(process.env["CI"]);

/** Drives the real built app on a throwaway database. Run `npm run build` first. */
export function appTests(port: number, data: string, browser: PlaywrightTestConfig["use"]): PlaywrightTestConfig {
  return defineConfig({
    testDir: "e2e", outputDir: `test-results/${data}`, fullyParallel: true, workers: slow ? 2 : 4, retries: 0, timeout: slow ? 180_000 : 45_000, expect: { timeout: slow ? 20_000 : 5_000 }, reporter: "line",
    use: { baseURL: `http://localhost:${port}`, viewport: { width: 360, height: 740 }, hasTouch: true, timezoneId: "Asia/Kolkata", locale: "en-IN", trace: "retain-on-failure", actionTimeout: slow ? 30_000 : 10_000, ...browser },
    webServer: {
      command: `node e2e/clean.mjs && npx next start -p ${port} -H localhost`, url: `http://localhost:${port}/api/ping`, timeout: 60_000, reuseExistingServer: false,
      env: { FICKLE_DATA_DIR: `.data/${data}`, DATABASE_URL: "" },
    },
  });
}
export { devices };
export default appTests(3210, "e2e", { channel: "chrome" });
