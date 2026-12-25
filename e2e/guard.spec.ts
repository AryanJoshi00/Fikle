import { expect, test } from "@playwright/test";
import { choose, halfLoaded, signIn } from "./helpers";

test.describe.configure({ mode: "serial" }); // they share the internal account

test("nothing is served, saved or counted without signing in and finishing the profile", async ({ page, request, baseURL }) => {
  for (const u of ["/api/suggest?q=dal", "/api/count"]) expect((await request.get(u)).status()).toBe(401);
  expect((await request.post("/api/seen", { data: { kind: "opened", recipes: ["chole"] } })).status()).toBe(401);
  for (const u of ["/", "/discover", "/recipe/chole", "/plan", "/profile", "/start", "/consent"]) { const r = await request.get(u, { maxRedirects: 0 }); expect(r.status(), u).toBe(307); expect(r.headers()["location"]).toMatch(/^\/signin/); }
  const r = await request.get("/signin"), h = r.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'"); expect(h["cache-control"]).toContain("no-store"); expect(h["x-robots-tag"]).toContain("noindex"); expect(h["x-powered-by"]).toBeUndefined();
  const app = await (await request.get("/manifest.webmanifest")).json() as { display: string; icons: { src: string }[] }; expect(app.display).toBe("standalone");
  for (const i of [...app.icons.map((x) => x.src), "/apple-icon.png"]) expect((await request.get(i)).headers()["content-type"], i).toBe("image/png");
  // Signing in only ever leads back into Fickle.
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example"]) {
    await page.context().clearCookies(); await page.goto(`/signin?next=${encodeURIComponent(bad)}`); await signIn(page, "internal"); await expect(page.getByRole("button", { name: "I agree" })).toBeVisible(); expect(new URL(page.url()).origin).toBe(baseURL);
  }
  const c = (await page.context().cookies()).find((x) => x.name === "fickle")!;
  expect(c).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  expect((await page.request.get("/api/suggest?q=dal")).status()).toBe(401); // signed in, but no profile yet (SAF-06)
  await page.goto("/consent"); await page.getByRole("button", { name: "No thanks, sign me out" }).click(); await expect(page).toHaveURL(/\/signin/); // CON-03
});

test("what someone taps or types before the page is ready still counts", async ({ page }) => {
  await signIn(page, "internal");
  await page.getByRole("button", { name: "I agree" }).click();
  await expect(page.getByRole("heading", { name: "What do you eat?" })).toBeVisible();
  let ready = await halfLoaded(page, "/start/diet");
  await choose(page, "Jain"); await ready();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/start\/jain/);

  ready = await halfLoaded(page, "/start/jain");
  await choose(page, "Mushroom"); await choose(page, "Potato"); await ready();
  await expect(page.getByRole("checkbox", { name: "Mushroom" })).toBeChecked(); await expect(page.getByRole("checkbox", { name: "Potato" })).not.toBeChecked();
  await page.getByRole("button", { name: "Confirm my exclusions" }).click();
  await expect(page.getByRole("heading", { name: "Any allergies?" })).toBeVisible();
  await page.goto("/start/jain");
  await expect(page.getByRole("checkbox", { name: "Mushroom" })).toBeChecked(); await expect(page.getByRole("checkbox", { name: "Potato" })).not.toBeChecked();

  ready = await halfLoaded(page, "/start/allergies");
  await choose(page, "Peanuts"); await page.getByLabel("Something else").fill("kiwi"); await ready();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/“kiwi” hasn’t been added/)).toBeVisible(); // never quietly dropped (PRO-02)
  await page.getByLabel("Something else").fill(""); await page.getByRole("button", { name: "Continue" }).click();
  await page.goto("/start/tastes").catch(() => {});
  await expect(page).toHaveURL(/\/start\/never/);
  ready = await halfLoaded(page, "/start/never");
  await choose(page, "Alcohol"); await page.getByLabel("Add another food").fill("baingan"); await ready();
  await page.getByRole("button", { name: /^Brinjal/ }).click(); await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "What do you like?" })).toBeVisible();
  ready = await halfLoaded(page, "/start/tastes");
  await page.getByLabel("Gujarati").selectOption("like"); await ready();
  await page.getByRole("button", { name: "Continue" }).click(); await expect(page.getByRole("heading", { name: "How do you cook?" })).toBeVisible();
  for (const next of ["Any nutrition preference?", "Review your profile"]) { await page.getByRole("button", { name: "Skip" }).click(); await expect(page.getByRole("heading", { name: next })).toBeVisible(); }
  for (const t of ["Mushroom", "peanuts", "Alcohol", "Brinjal", "Likes: Gujarati"]) await expect(page.locator("main")).toContainText(t);
});

/** QLT-07: main content within 2.5 seconds on a mid-range phone on 4G. Slows the processor 4 times and the connection to slow 4G (1.6 Mbit/s). */
test("pages show their content within 2.5 seconds on 4G", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chrome can imitate a slower phone");
  await signIn(page, "internal"); await page.getByRole("button", { name: "Finish and see recipes" }).click(); await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  const phone = await page.context().newCDPSession(page);
  await phone.send("Network.enable");
  await phone.send("Network.setCacheDisabled", { cacheDisabled: true }); // the worst case: a first visit
  await phone.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8 });
  await phone.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const slow: string[] = [];
  for (const url of ["/", "/discover?show=all", "/recipe/rajma-chawal", "/kitchen/matches", "/plan", "/plan/shopping", "/cookbook"]) {
    await page.goto(url); await expect(page.locator("main h1")).toBeVisible(); await page.waitForTimeout(300);
    const t = await page.evaluate(() => new Promise<{ lcp: number; cls: number; kb: number }>((ok) => {
      let lcp = 0, cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) cls += e.value; }).observe({ type: "layout-shift", buffered: true });
      setTimeout(() => ok({ lcp, cls, kb: [...performance.getEntriesByType("resource"), ...performance.getEntriesByType("navigation")].reduce((n, e) => n + (e as PerformanceResourceTiming).transferSize, 0) / 1024 }), 200);
    }));
    const line = `${url}: ${(t.lcp / 1000).toFixed(2)} s, ${Math.round(t.kb)} KB, shift ${t.cls.toFixed(3)}`;
    test.info().annotations.push({ type: "speed", description: line }); console.log(line);
    if (t.lcp > 2500 || t.cls > 0.1) slow.push(line);
  }
  expect(slow).toEqual([]);
});
