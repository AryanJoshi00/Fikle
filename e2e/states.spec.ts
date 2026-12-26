import { spawn, type ChildProcess } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { createAccount } from "../src/server/accounts.ts";
import { migrate, openOnline } from "../src/server/db.ts";
import { calm, choose, expect, onboard, tab, test } from "./helpers";

const tidy = async (page: Page, name: string) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 200)}`), name).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} is too wide`).toBe(0);
};

test("every empty state says what to do next, and a slow page shows that it is loading", async ({ page }) => {
  await onboard(page, "checker", { diet: "Vegan" });
  await page.goto("/kitchen"); await page.waitForURL(/staples/); await page.waitForLoadState("networkidle"); await page.getByRole("button", { name: "Continue to my kitchen" }).click(); await expect(page).toHaveURL(/kitchen$/);
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  for (const [url, says] of [
    ["/kitchen", "Your kitchen is empty"], ["/kitchen/matches", "No matches yet"], ["/cookbook", "No saved recipes yet"], ["/cookbook/cooked", "Nothing cooked yet"], ["/profile/hidden", "No hidden recipes"],
    ["/plan/shopping", "Nothing to buy yet"], [`/plan/choose?date=${day}&meal=dinner&tab=saved`, "No saved recipes yet"], [`/plan/choose?date=${day}&meal=dinner&tab=search&q=zzzz`, "No recipes match"],
    ["/recipe/not-a-recipe", "We can’t find that page"], ["/recipe/not-a-recipe/cook", "We can’t find that page"], ["/no-such-page", "We can’t find that page"],
  ] as const) { await page.goto(url); await expect(page.getByText(says), url).toBeVisible(); await tidy(page, url); }
  for (const [url, title] of [["/no-such-page", "Page not found"], ["/recipe/not-a-recipe", "Page not found"], ["/recipe/not-a-recipe/cook", "Page not found"], ["/profile/edit/allergies", "Any allergies?"]] as const) { await page.goto(url); await expect(page, url).toHaveTitle(`${title} | Fickle`); }

  // DIS-08: the cause is named, and the one button offered fixes it.
  for (const [url, fix] of [["/discover?q=zzzz", /search/i], ["/discover?difficulty=advanced&meal=dessert", /filter/i], ["/discover?q=omelette", /profile|search/i]] as const) {
    await page.goto(url); await expect(page.locator("main").getByRole("link", { name: fix }).first(), url).toBeVisible(); await tidy(page, url);
  }

  // X1. The next page takes a while, so the tab answers at once with the loading picture.
  await page.goto("/"); await page.waitForLoadState("networkidle");
  await page.route("**/plan*", async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
  await tab(page, "Plan"); await expect(page.getByRole("status").filter({ hasText: "Loading" })).toBeVisible({ timeout: 1200 });
  await expect(page.getByRole("heading", { name: "Weekly plan" })).toBeVisible();
});

test("timers keep going across steps and a reload, and last week can be repeated", async ({ page }) => {
  await page.clock.install(); await onboard(page, "helper", { diet: "Vegetarian" });
  const start = (n: number) => page.getByRole("button", { name: `Start ${n} min timer` }), left = page.getByRole("timer"), next = page.getByRole("button", { name: "Next step" });
  // With the phone on its side, a step can still be read above the bars.
  const upright = page.viewportSize()!; await page.setViewportSize({ width: 740, height: 360 }); await page.goto("/recipe/paneer-bhurji/cook"); await page.waitForLoadState("networkidle"); await next.click();
  const words = (await page.getByText("Add the ginger, garlic").boundingBox())!, bar = (await next.boundingBox())!; expect(words.y).toBeGreaterThan(0); expect(words.y + words.height).toBeLessThan(bar.y);
  await tidy(page, "on its side"); await page.getByRole("button", { name: "Back a step" }).click(); await page.setViewportSize(upright);
  await page.goto("/recipe/paneer-bhurji/cook"); await page.waitForLoadState("networkidle"); await start(5).click(); await expect(left).toHaveText(/^(5:00|4:5\d)$/); await expect(start(5)).toHaveCount(0);
  await next.click(); await expect(left).toBeVisible(); await tidy(page, "timer running"); await page.clock.fastForward("02:00"); await expect(left).toHaveText(/^2:\d\d$/);
  await page.reload(); await expect(left).toHaveText(/^2:\d\d$/); await page.clock.fastForward("03:01");
  const over = page.getByRole("alert").filter({ hasText: "Time’s up: 5 min timer, step 1" }); await expect(over).toBeVisible(); await tidy(page, "timer finished");
  await page.getByRole("button", { name: "+1 min for the 5 min timer" }).click(); await expect(over).toHaveCount(0); await expect(left).toHaveText(/^(1:00|0:5\d)$/); await page.clock.fastForward("01:01"); await expect(over).toBeVisible();
  await page.getByRole("button", { name: "Stop the 5 min timer" }).click(); await expect(over).toHaveCount(0);
  await page.goto("/recipe/paneer-bhurji/cook"); await page.waitForLoadState("networkidle"); await expect(left).toHaveCount(0);

  const date = (days: number) => new Date(Date.now() + days * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), says = (t: string) => expect(page.getByRole("status").filter({ hasText: t })).toBeVisible();
  for (const [q, name] of [["chole", "Punjabi Chole"], ["lemon rice", "Lemon Rice"]] as const) { await page.goto(`/plan/choose?date=${date(0)}&meal=dinner&tab=search&q=${q}`); await page.waitForLoadState("networkidle"); await page.getByRole("button", { name: new RegExp(`^Add to dinner: .*${name}`) }).click(); await page.waitForURL(/week=/); }
  await expect(page.getByRole("button", { name: /Repeat last week/ })).toHaveCount(0); // only an empty week offers it
  await page.goto(`/plan?week=${date(7)}`); await page.waitForLoadState("networkidle"); await tidy(page, "repeat last week"); const repeat = page.getByRole("button", { name: "Repeat last week (2 dishes)" }), dish = page.locator("main li button").filter({ hasText: "Punjabi Chole" });
  await repeat.click(); await says("2 dishes added"); await expect(dish).toHaveCount(1); await expect(repeat).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click(); await expect(dish).toHaveCount(0); await repeat.click(); await expect(dish).toHaveCount(1);
  await page.reload(); await expect(dish).toHaveCount(1); await page.goto("/plan"); await expect(dish).toHaveCount(1); // last week's own dishes are untouched
});

/** The app as it runs online, with a real Postgres connection that can be cut. Drafts must never appear there. */
test("online: drafts stay hidden, and losing the database shows an error, never an unfiltered recipe", async ({ browser, browserName }) => {
  test.skip(browserName !== "chromium", "iPhone Safari keeps online sign-ins only over https, which this computer does not have"); test.setTimeout(90_000);
  const inner = await PGlite.create(), open = async () => { const s = new PGLiteSocketServer({ db: inner, port: 5497, host: "127.0.0.1", maxConnections: 10 }); await s.start(); return s; };
  let server = await open(), app: ChildProcess | undefined, log = "";
  const url = "postgres://postgres:postgres@127.0.0.1:5497/postgres", at = "http://localhost:3297", password = "stand-in-password";
  try {
    const db = await openOnline(url); await migrate(db); await createAccount(db, { username: "pilot", firstName: "Pia", password, role: "tester" }); await createAccount(db, { username: "admin", firstName: "Ada", password, role: "internal" }); await db.close();
    app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3297", "-H", "localhost"], { env: { ...process.env, DATABASE_URL: url, PILOT_CONTACT: "Asha" }, stdio: ["ignore", "pipe", "pipe"] });
    for (const s of [app.stdout!, app.stderr!]) s.on("data", (d) => { log += d; });
    await expect.poll(() => fetch(`${at}/api/ping`).then((r) => r.status, () => 0), { timeout: 30_000 }).toBe(204);
    const start = async (name: string) => {
      const page = calm(await (await browser.newContext({ baseURL: at, viewport: { width: 360, height: 740 } })).newPage());
      await page.goto("/signin"); await page.getByText("Trouble signing in?").click(); await expect(page.getByText(/Asha/).first()).toBeVisible(); // ACC-07
      await page.getByLabel("Username").fill(name); await page.getByLabel("Password", { exact: true }).fill(password); await page.getByRole("button", { name: "Sign in" }).click();
      await page.getByRole("button", { name: "I agree" }).click(); await choose(page, "Vegetarian"); await page.getByRole("button", { name: "Continue" }).click(); await expect(page.getByRole("heading", { name: "Any allergies?" })).toBeVisible();
      await choose(page, "Peanuts"); await page.getByRole("button", { name: "Continue" }).click();
      for (const h of ["Foods you never eat", "What do you like?", "How do you cook?", "Any nutrition preference?"]) { await expect(page.getByRole("heading", { name: h })).toBeVisible(); await page.getByRole("button", { name: "Skip" }).click(); }
      await page.getByRole("button", { name: "Finish and see recipes" }).click(); return page;
    };
    const found = (p: Page) => p.evaluate(() => fetch("/api/suggest?q=chole").then(async (r) => ((await r.json()) as { recipes: { id: string }[] }).recipes.map((x) => x.id)));
    // An admin sees every draft, marked as one, and the same running app still shows a tester none of them (TEC-04).
    const admin = await start("admin"); await expect(admin.getByText("Only admins see recipes marked Draft.")).toBeVisible(); await expect(admin.getByText("Draft", { exact: true }).first()).toBeVisible();
    await admin.goto("/recipe/chole"); await expect(admin.getByText("Draft recipe.")).toBeVisible(); await tidy(admin, "admin draft"); expect(await found(admin)).toContain("chole");
    const page = await start("pilot"); await expect(page.getByText("No recipes have been published yet")).toBeVisible(); await expect(page.getByText("Draft")).toHaveCount(0);
    expect(await found(page)).toEqual([]); await page.goto("/recipe/chole/cook"); await expect(page.getByText("We can’t find that page")).toBeVisible();
    await page.goto("/recipe/chole"); await expect(page.getByText("We can’t find that page")).toBeVisible(); await page.goto("/design"); await expect(page.getByText("We can’t find that page")).toBeVisible(); // TEC-04
    const c = (await page.context().cookies()).find((x) => x.name === "__Host-fickle")!; expect(c).toMatchObject({ secure: true, httpOnly: true, sameSite: "Lax" });

    // Errors are written down without saying who, what they typed or which recipe (TEC-14): a page, a change and a phone.
    const kept = async () => (await inner.query<{ row: string }>("select concat_ws(' ', source, place, name, times) as row from fickle.errors order by 1")).rows.map((r) => r.row);
    expect(await kept()).toEqual([]);
    await page.goto("/kitchen/quick"); await inner.exec("alter table fickle.kitchens rename to hidden");
    await admin.goto("/recipe/chole"); await expect(admin.getByText("Something went wrong")).toBeVisible();
    await page.goto("/profile/feedback"); await expect(page.getByText("Something went wrong")).toBeVisible(); await inner.exec("alter table fickle.hidden rename to kitchens; alter table fickle.tester_feedback rename to hidden");
    await page.goto("/profile/feedback"); await page.getByLabel("Your message").fill("Private words"); await page.waitForLoadState("networkidle"); await page.getByRole("button", { name: "Send feedback" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Your change wasn’t saved." })).toBeVisible(); await inner.exec("alter table fickle.hidden rename to tester_feedback");
    await page.evaluate(() => { for (let i = 0; i < 3; i++) { const e = new TypeError("Private words"); e.stack = `TypeError: Private words\n    at ${location.origin}/_next/static/chunks/a.js:1:2`; window.dispatchEvent(new ErrorEvent("error", { error: e })); } });
    await expect.poll(kept).toEqual(["change /profile/feedback PostgresError 42P01 1", "page /profile/feedback PostgresError 42P01 1", "page /recipe/* PostgresError 42P01 1", "phone /profile/feedback TypeError 1"]);
    expect(JSON.stringify((await inner.query("select * from fickle.errors")).rows)).not.toMatch(/Private|chole|pilot|Pia/);
    expect(await fetch(`${at}/api/trouble`, { method: "POST", body: "{}" }).then((r) => r.status)).toBe(401);

    await page.goto("/profile/feedback"); await page.getByLabel("Your message").fill("Typed before the fault"); await page.waitForLoadState("networkidle");
    await server.stop();
    await page.getByRole("button", { name: "Send feedback" }).click(); await expect(page.getByRole("alert").filter({ hasText: "Something went wrong. Your change wasn’t saved." })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByLabel("Your message")).toHaveValue("Typed before the fault"); // QLT-09
    await page.goto("/discover?show=all"); await expect(page.getByText("Something went wrong")).toBeVisible({ timeout: 25_000 }); await tidy(page, "error page"); // X3, SAF-06
    expect(await page.locator('a[href^="/recipe/"]').count()).toBe(0);
    server = await open();
    await page.getByRole("button", { name: "Try again" }).click(); await expect(page.getByText("0 recipes")).toBeVisible({ timeout: 25_000 });
    await page.goto("/profile"); await expect(page.locator("main")).toContainText("peanuts"); // still there afterwards
    for (const secret of [password, "Typed before the fault", "peanut", c.value]) expect(log).not.toContain(secret); // ACC-03
  } finally { app?.kill(); await server.stop().catch(() => {}); await inner.close(); }
});
