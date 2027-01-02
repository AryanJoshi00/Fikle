import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { loadAllRecipes } from "../src/catalogue.ts";
import { choose, expect, onboard, signIn, test } from "./helpers";

/** The extra changes made by aj in the aj-uiux branch (PRD 3.3), as people use them. */
const recipes = loadAllRecipes(), steps = (id: string) => recipes.find((r) => r.id === id)!.method.length;
const daysFrom = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const says = (p: Page, text: string | RegExp) => expect(p.getByRole("status").filter({ hasText: text })).toBeVisible();
const open = async (p: Page, url: string) => { await p.goto(url); await p.waitForLoadState("networkidle"); };
const tidy = async (page: Page, name: string) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 200)}`), name).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} is too wide`).toBe(0);
  expect.soft(await page.evaluate(() => [...document.querySelectorAll("main button, main a, dialog[open] button, dialog[open] label")].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.height < 43.5 && !e.closest("article") && !(e as HTMLElement).className.includes("after:"); }).map((e) => e.outerHTML.slice(0, 120))), `${name} has small targets`).toEqual([]);
};

test("a whole meal: planned together, cooked together, and taken out of the kitchen", async ({ page }) => {
  test.setTimeout(120_000); await page.clock.install(); await onboard(page, "chef"); const d = page.getByRole("dialog"), errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  // Whole spices are on the list, in their own group.
  await open(page, "/kitchen/staples"); await expect(page.getByRole("group", { name: "Spices and dried herbs" }).getByRole("checkbox", { name: "Cloves" })).toBeVisible(); await tidy(page, "staples"); await choose(page, "Cloves"); await page.getByRole("button", { name: "Continue to my kitchen" }).click(); await expect(page).toHaveURL(/kitchen$/);
  await expect(page.locator("main")).not.toContainText("Tick my spices"); await expect(page.locator("main")).toContainText("Cloves");
 
  // Planned in one go from the recipe, and Undo takes all of it back.
  await open(page, "/recipe/dal-tadka"); await expect(page.getByRole("region", { name: "Complete your meal" }).getByRole("link", { name: "Matar Pulao" })).toBeVisible(); await tidy(page, "recipe");
  const plan = async () => { await page.getByRole("button", { name: "Add to plan" }).click(); await choose(page, "Dinner"); await choose(page, "Matar Pulao"); await tidy(page, "plan a meal"); await d.getByRole("button", { name: "Add to plan" }).click(); await says(page, "2 dishes added to dinner"); };
  await plan(); await page.getByRole("button", { name: "Undo" }).click(); await says(page, "Undone"); await open(page, "/plan"); await expect(page.getByRole("link", { name: /^Cook together/ })).toHaveCount(0);
  await open(page, "/recipe/dal-tadka"); await plan();
  await open(page, "/plan"); await tidy(page, "plan"); await page.getByRole("link", { name: /^Cook together: dinner/ }).click(); await expect(page).toHaveURL(/plan\/cook/); await page.waitForLoadState("networkidle"); await tidy(page, "cook together");
  const dishes = page.getByRole("navigation", { name: "Dishes in this meal" }), go = (name: string) => dishes.getByRole("button", { name }).click(), next = page.getByRole("button", { name: "Next step" });
  // Go to a step with a timer, start it, and move to the other dish.
  const timed = page.getByRole("button", { name: /^Start .* timer$/ }).first(); while (!(await timed.count())) await next.click();
  await timed.click(); await expect(page.getByRole("timer")).toBeVisible(); await go("Matar Pulao"); await expect(page.getByRole("heading", { name: "Matar Pulao" })).toBeVisible(); await expect(page.getByText(`Step 1 of ${steps("matar-pulao")}`)).toBeVisible();
  await expect(page.locator("main")).toContainText(/Step \d+, Dal Tadka/); await page.clock.fastForward("02:30:00"); await expect(page.getByRole("alert").filter({ hasText: /Time’s up: .*, Dal Tadka/ })).toBeVisible(); await tidy(page, "another dish rings");
  // It rings on another cooking page too, and each dish keeps its step after a reload.
  await next.click(); await open(page, "/recipe/kanda-poha/cook"); await expect(page.getByRole("alert").filter({ hasText: "Dal Tadka" })).toBeVisible(); await page.goBack(); await page.waitForLoadState("networkidle"); await go("Matar Pulao"); await expect(page.getByText(`Step 2 of ${steps("matar-pulao")}`)).toBeVisible();
  // Finishing one dish goes on to the other and leaves its timer alone.
  while (await next.count()) await next.click();
  await page.getByRole("button", { name: "Finish" }).click(); await d.getByRole("button", { name: "Yes, I cooked this" }).click(); await expect(d).toContainText("Marked as cooked."); await d.getByRole("button", { name: "Skip" }).click(); await expect(d.getByRole("heading", { name: "What did you use?" })).toBeVisible(); await d.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name: "Dal Tadka" })).toBeVisible(); await expect(dishes.getByRole("button", { name: /Matar Pulao/ })).toBeDisabled(); await expect(page.getByRole("alert").filter({ hasText: "Time’s up" })).toBeVisible();
  while (await next.count()) await next.click();
  await page.getByRole("button", { name: "Finish" }).click(); await d.getByRole("button", { name: "Yes, I cooked this" }).click(); await d.getByRole("button", { name: "Skip" }).click(); await expect(page).toHaveURL(/\/plan(\?|$|#)/);
  await page.waitForLoadState("networkidle"); const today = page.locator("[data-today]"); await expect(today.getByRole("button", { name: /Dal Tadka.*Cooked/ })).toBeVisible(); await expect(today.getByRole("button", { name: /Matar Pulao.*Cooked/ })).toBeVisible();
  await open(page, `/plan/cook?date=${daysFrom(0)}&meal=dinner`); await expect(page.getByText("Nothing left to cook")).toBeVisible(); await tidy(page, "nothing left"); for (const bad of ["", "?date=x&meal=dinner", `?date=${daysFrom(0)}&meal=tea`]) { await page.goto(`/plan/cook${bad}`); await expect(page).toHaveURL(/\/plan$/); }
  expect(errors).toEqual([]);
});

test("soaking, spice, notes and amounts", async ({ page }) => {
  test.setTimeout(120_000); await onboard(page, "planner"); const d = page.getByRole("dialog"), main = page.locator("main");
  // HOM-11
  await open(page, `/plan/choose?date=${daysFrom(1)}&meal=dinner&tab=search&q=rajma`); await page.getByRole("button", { name: /^Add to dinner: Rajma/ }).click(); await page.waitForURL(/week=/);
  await open(page, "/"); const ahead = page.getByRole("region", { name: "Get ready ahead" }); await expect(ahead).toContainText("soak the rajma"); await expect(ahead).toContainText("tomorrow’s dinner, Rajma Chawal"); await tidy(page, "start ahead");
  const started = ahead.getByRole("button", { name: /^I’ve started this/ }); await started.click(); await says(page, "We won’t remind you again"); await expect(ahead).toHaveCount(0); await page.getByRole("button", { name: "Undo" }).click(); await expect(ahead).toBeVisible(); await started.click(); await expect(ahead).toHaveCount(0);
  await page.reload(); await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible(); await expect(ahead).toHaveCount(0);
  // PRO-12 and the filter
  await open(page, "/profile/edit/cooking"); await page.getByRole("group", { name: "How spicy do you like it?" }).locator("label").filter({ hasText: "Mild" }).click(); await page.getByRole("button", { name: "Save", exact: true }).click(); await open(page, "/profile"); await expect(main).toContainText("Spice: Mild");
  await open(page, "/discover?spice=hot"); await expect(main.getByRole("link", { name: "Thai Basil Tofu" })).toBeVisible(); await expect(main.getByRole("link", { name: "Aamras" })).toHaveCount(0);
  // RCP-12: the note is on the recipe and in the steps.
  await open(page, "/recipe/rajma-chawal"); await page.getByRole("button", { name: "Add a note" }).click(); await d.getByRole("button", { name: "Save note" }).click(); await expect(d).toContainText("Write a note first."); await tidy(page, "note"); await d.getByLabel("Your note").fill("Used less salt\nKids liked it"); await d.getByRole("button", { name: "Save note" }).click(); await says(page, "Note saved");
  await expect(main).toContainText("Kids liked it"); await open(page, "/recipe/rajma-chawal/cook"); await expect(main).toContainText("Used less salt"); await tidy(page, "cooking with a note");
  await open(page, "/recipe/rajma-chawal"); await page.getByRole("button", { name: "Change note" }).click(); await d.getByRole("button", { name: "Delete note" }).click(); await says(page, "Note deleted"); await expect(main).not.toContainText("Kids liked it"); await page.getByRole("button", { name: "Undo" }).click(); await expect(main).toContainText("Kids liked it");
  // KIT-16: from the plan, with the servings planned.
  await open(page, "/kitchen/staples"); await page.getByRole("button", { name: /Continue to my kitchen|Save staples/ }).click(); await expect(page).toHaveURL(/kitchen$/);
  await page.waitForLoadState("networkidle"); await page.getByRole("button", { name: "Add ingredients" }).click(); await d.getByLabel("Ingredient").fill("rajma"); await d.getByRole("button", { name: /^Rajma/ }).click();
  await d.getByRole("button", { name: "Set amount for Rajma" }).click(); await d.getByLabel("Amount (optional)").fill("1"); await d.getByLabel("Unit").selectOption("kg"); await d.getByRole("button", { name: "Save" }).click(); await d.getByRole("button", { name: "Close" }).click(); await expect(main).toContainText("1 kg");
  await open(page, `/plan?week=${daysFrom(1)}`); await main.getByRole("button", { name: /^Rajma Chawal/ }).click(); await d.getByRole("button", { name: "Mark as cooked" }).click(); await expect(d.getByRole("heading", { name: "What did you use?" })).toBeVisible(); const amount = d.getByRole("checkbox", { name: /Rajma.*left, was 1 kg/ }); await expect(amount).toBeChecked(); await tidy(page, "what did you use");
  await d.getByRole("button", { name: "Update my kitchen" }).click(); await says(page, "Kitchen updated"); await open(page, "/kitchen"); await expect(main).toContainText(/Rajma\D*\d{3} g/); await expect(main).not.toContainText("1 kg");
  await open(page, "/kitchen"); await signOutSafe(page);
});
/** The records are still there on the next visit. */
async function signOutSafe(page: Page) {
  await page.context().clearCookies(); await signIn(page, "planner"); await open(page, "/recipe/rajma-chawal"); await expect(page.locator("main")).toContainText("Kids liked it");
}
