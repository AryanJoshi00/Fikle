import { appTests, devices } from "./playwright.config.ts";

/** The same tests in WebKit, the engine inside iPhone Safari. The first time, run `npx playwright install webkit`. */
const { userAgent, deviceScaleFactor, isMobile } = devices["iPhone 13"];
const tests = appTests(3212, "e2e-iphone", { browserName: "webkit", userAgent, deviceScaleFactor, isMobile });
/** Recording each step, to explain a failure, more than doubles the time a test takes in this engine. The app itself is as quick as in Chrome. */
export default { ...tests, timeout: Math.max(tests.timeout ?? 0, 100_000) };
