import { appTests, devices } from "./playwright.config.ts";

/** The same tests in WebKit, the engine inside iPhone Safari. The first time, run `npx playwright install webkit`. */
const { userAgent, deviceScaleFactor, isMobile } = devices["iPhone 13"];
export default appTests(3212, "e2e-iphone", { browserName: "webkit", userAgent, deviceScaleFactor, isMobile });
