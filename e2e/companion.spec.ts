import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { choose, expect, onboard, tab, test } from "./helpers";

/** Open Fickle, decide what you need, get useful suggestions, find something to eat (PRD DEC-30). */
const daysFrom = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const says = (p: Page, text: string | RegExp) => expect(p.getByRole("status").filter({ hasText: text })).toBeVisible();
const open = async (p: Page, url: string) => { await p.goto(url); await p.waitForLoadState("networkidle"); };
const tidy = async (page: Page, name: string) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 200)}`), name).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} is too wide`).toBe(0);
};
const dish = (p: Page) => p.locator("main article").getByRole("heading", { level: 2 });
const answers = (p: Page) => p.getByRole("group", { name: "Your answer" });

test("find something to eat: two questions, buttons, reasons, undo, and likes kept in the Cookbook", async ({ page }) => {
  test.setTimeout(90_000); const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message)); await onboard(page, "taster");
  await tidy(page, "home"); const start = page.getByRole("navigation", { name: "What would you like to do?" }); await expect(start.getByRole("link")).toHaveCount(3);
  await start.getByRole("link", { name: /Find something to eat right now/ }).click(); await expect(page.getByRole("heading", { name: "What meal are we sorting out?" })).toBeVisible(); await tidy(page, "which meal");
  await page.getByRole("link", { name: /^Dinner/ }).click(); await expect(page.getByRole("heading", { name: "What should we use?" })).toBeVisible(); await tidy(page, "what to use");
  await page.getByRole("link", { name: /^Show me anything/ }).click(); await expect(dish(page)).toBeVisible(); await page.waitForLoadState("networkidle"); await tidy(page, "one dish");
  const first = await dish(page).innerText(); await answers(page).getByRole("button", { name: "Not this" }).click(); await expect(dish(page)).not.toHaveText(first);
  await page.getByRole("button", { name: "Not in the mood" }).click(); await expect(page.locator("main")).toContainText("back tomorrow");
  expect(await page.evaluate(() => document.activeElement === document.body), "focus is kept").toBe(false);
  const second = await dish(page).innerText(); await answers(page).getByRole("button", { name: "Undo" }).click(); await expect(dish(page)).toHaveText(first);
  await answers(page).getByRole("button", { name: "Like" }).click(); await expect(dish(page)).toHaveText(second); await expect(page.locator("main")).toContainText(`${first} is in your Cookbook`); await tidy(page, "liked");
  // Looking at a recipe and coming back carries on from the same card.
  await page.getByRole("link", { name: `Open recipe: ${second}` }).click(); await expect(page.getByRole("heading", { level: 1, name: second })).toBeVisible(); await page.goBack(); await expect(dish(page)).toHaveText(second);
  await answers(page).getByRole("button", { name: "Not this" }).click(); await page.getByRole("button", { name: "Don’t like this dish" }).click(); await expect(page.locator("main")).toContainText("won’t suggest it again"); await page.waitForLoadState("networkidle");
  await open(page, "/cookbook"); await expect(page.locator("main")).toContainText(first); await open(page, "/profile/hidden"); await expect(page.locator("main")).toContainText(second);
  // On a slow connection, leaving straight after a like loses nothing: Undo still works, and the Cookbook catches up.
  await open(page, "/now?meal=lunch&use=any"); await page.route("**/now?*", async (r) => { if (r.request().method() === "POST") await new Promise((ok) => setTimeout(ok, 1200)); await r.continue(); });
  const slow = await dish(page).innerText(); await answers(page).getByRole("button", { name: "Like" }).click(); await expect(dish(page)).not.toHaveText(slow); const later = await dish(page).innerText(); await answers(page).getByRole("button", { name: "Like" }).click();
  await page.getByRole("link", { name: /liked\. Open your Cookbook/ }).click(); await expect(page.getByRole("heading", { level: 1, name: "Cookbook" })).toBeVisible(); await expect(page.locator("main")).toContainText(slow, { timeout: 10_000 }); await expect(page.locator("main")).toContainText(later, { timeout: 10_000 });
  await page.goBack(); await expect(page.locator("main")).toContainText(`${later} is in your Cookbook`); await answers(page).getByRole("button", { name: "Undo" }).click(); await expect(dish(page)).toHaveText(later); await expect(page.locator("main article").first()).not.toContainText("In your Cookbook"); await page.waitForTimeout(1500); await page.unrouteAll({ behavior: "wait" });
  await open(page, "/cookbook"); await expect(page.locator("main")).toContainText(slow); await expect(page.locator("main")).not.toContainText(later);
  // An empty kitchen says what to do next.
  await open(page, "/now?meal=breakfast&use=have"); await expect(page.getByRole("link", { name: "Allow a few extra" })).toBeVisible(); await expect(page.getByRole("link", { name: "Add to my kitchen" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("find something to eat: swiping, and a short drag that changes nothing", async ({ page }) => {
  await onboard(page, "swiper"); await open(page, "/now?meal=dinner&use=any");
  const swipe = async (by: number) => { const b = (await page.locator("main article").boundingBox())!, y = b.y + 80, x = b.x + b.width / 2; await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(x + (by * i) / 6, y + i); await page.mouse.up(); };
  const first = await dish(page).innerText(); await swipe(40); await page.waitForTimeout(300); await expect(dish(page)).toHaveText(first); await expect(page).toHaveURL(/\/now/);
  await swipe(150); await expect(dish(page)).not.toHaveText(first); await expect(page.locator("main")).toContainText(`${first} is in your Cookbook`);
  const second = await dish(page).innerText(); await swipe(-150); await expect(dish(page)).not.toHaveText(second); await expect(page.locator("main")).toContainText(`Why not ${second}?`); await expect(page).toHaveURL(/\/now/);
  // All the way to the end, and round again.
  while (await dish(page).count()) await answers(page).getByRole("button", { name: "Not this" }).click({ timeout: 2000 }).catch(() => {});
  await expect(page.getByText("That’s everything for now")).toBeVisible(); await page.waitForLoadState("networkidle"); await page.getByRole("link", { name: "Go through them again" }).click(); await expect(dish(page)).toBeVisible();
});

test("plan my week: three questions, locks, other dishes, and a shopping list", async ({ page }) => {
  test.setTimeout(90_000); await onboard(page, "weekly"); await page.getByRole("link", { name: /^Plan my week/ }).click(); await expect(page.getByRole("heading", { level: 1, name: "Plan my week" })).toBeVisible(); await page.waitForLoadState("networkidle"); await tidy(page, "plan my week");
  await page.getByRole("button", { name: "More people" }).click(); await choose(page, "Next week"); await choose(page, "Lunch"); await choose(page, "Sunday");
  await page.getByRole("button", { name: "Suggest my meals" }).click(); await page.waitForURL(/\/plan\?week=/); await says(page, "6 dishes planned");
  const panel = page.getByRole("region", { name: "Your suggested plan" }), rows = page.locator("main li button[aria-haspopup=dialog]"), names = async () => (await rows.allInnerTexts()).map((t) => t.split("\n")[0]!);
  await expect(panel).toContainText("6 that aren’t"); await page.waitForLoadState("networkidle"); await tidy(page, "suggested week"); await expect(rows.first()).toContainText("Serves 3");
  const before = await names(); expect(new Set(before).size).toBe(6);
  await page.getByRole("button", { name: `Keep ${before[0]}` }).click(); await expect(panel).toContainText("5 that aren’t");
  await panel.getByRole("button", { name: "Try others" }).click(); await says(page, "5 dishes changed"); await expect.poll(async () => (await names())[1]).not.toBe(before[1]); expect((await names())[0]).toBe(before[0]);
  await page.getByRole("button", { name: "Undo" }).click(); await expect.poll(names).toEqual(before);
  // Locking everything still leaves a way to unlock.
  for (let i = 1; i < 6; i++) { await page.getByRole("button", { name: `Keep ${before[i]}` }).click(); await expect(page.getByRole("button", { name: `Keep ${before[i]}` })).toHaveAttribute("aria-pressed", "true"); }
  await expect(panel).toContainText("You’ve locked every dish"); await page.getByRole("button", { name: `Keep ${before[1]}` }).click(); await expect(panel).toContainText("1 that isn’t");
  // One dish at a time, and a meal made whole.
  const d = page.getByRole("dialog"); await rows.nth(1).click(); await tidy(page, "planned dish"); await d.getByRole("button", { name: "Suggest another dish" }).click(); await expect.poll(async () => (await names())[1]).not.toBe(before[1]);
  await panel.getByRole("button", { name: "Keep and shop" }).click(); await expect(page).toHaveURL(/\/plan\/shopping\?week=/); await expect(page.locator("main li").first()).toBeVisible(); await page.goBack(); await expect(panel).toHaveCount(0);
});

test("use-by dates, leftovers, mood, time and something similar", async ({ page }) => {
  test.setTimeout(90_000); await onboard(page, "saver"); const main = page.locator("main"), d = page.getByRole("dialog");
  await open(page, "/kitchen/staples"); await page.getByRole("button", { name: "Continue to my kitchen" }).click(); await expect(page).toHaveURL(/kitchen$/); await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Add ingredients" }).click(); await d.getByLabel("Ingredient").fill("paneer"); await d.getByRole("button", { name: /^Paneer/ }).first().click(); await d.getByRole("button", { name: "Done" }).click();
  await expect(main).not.toContainText("Use these soon"); await main.getByRole("button", { name: /^Paneer/ }).click(); await d.getByLabel("Use by").fill(daysFrom(1)); await d.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("region", { name: "Use these soon" })).toContainText("You have paneer"); await expect(page.getByRole("region", { name: "Use these soon" }).getByRole("article").first()).toBeVisible(); await tidy(page, "kitchen with a date");
  await page.getByRole("link", { name: "Use my leftovers" }).click(); await choose(page, "Plain cooked rice"); await expect(page).toHaveURL(/with=cooked_rice/); await expect(main).toContainText("within 1 day"); await expect(main.getByRole("link", { name: "Lemon Rice" })).toBeVisible(); await tidy(page, "leftovers");
  await tab(page, "Discover"); await page.getByRole("link", { name: "Something cheesy" }).click(); await expect(page).toHaveURL(/mood=cheesy/); await expect(main.getByRole("article").first()).toBeVisible();
  await open(page, "/discover"); await tidy(page, "discover"); await page.getByRole("link", { name: /^Overnight preparation/ }).click(); await expect(main.getByRole("article").filter({ hasText: "Rajma Chawal" })).toContainText("overnight");
  await open(page, "/recipe/rajma-chawal"); await expect(main).toContainText("Start this ahead"); await expect(page.getByRole("region", { name: "Cook once, eat twice" })).toBeVisible(); await tidy(page, "recipe"); await page.getByRole("button", { name: "More for Rajma Chawal" }).click(); await tidy(page, "options"); await d.getByRole("link", { name: "Show something similar" }).click(); await expect(page).toHaveURL(/similar$/); await expect(main.getByRole("article").first()).toBeVisible(); await tidy(page, "similar");
  // Every new screen fits the smallest phone, a phone on its side and a computer.
  for (const [width, height] of [[320, 568], [740, 360], [1440, 900]] as const) { await page.setViewportSize({ width, height }); for (const url of ["/", "/now", "/now?meal=dinner", "/now?meal=dinner&use=any", "/plan/week", "/kitchen/leftovers", "/discover"]) { await open(page, url); await tidy(page, `${url} at ${width}`); } }
  // No word is broken in two on the mood tiles, from the commonest small phone up.
  const broken = () => page.evaluate(() => [...document.querySelectorAll("a[href*='mood='] > span:last-child")].flatMap((e) => {
    const text = e.firstChild!, range = document.createRange(); let at = 0;
    return text.textContent!.split(" ").filter((w) => { range.setStart(text, at); range.setEnd(text, at + w.length); at += w.length + 1; return range.getClientRects().length > 1; });
  }));
  for (const width of [360, 390, 1440]) { await page.setViewportSize({ width, height: 800 }); await open(page, "/discover"); expect.soft(await broken(), `broken words at ${width}`).toEqual([]); }
});
