import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes } from "../src/catalogue.ts";
import { calm, choose, expect, halfLoaded, onboard, signIn, tab, test } from "./helpers";

const recipes = loadAllRecipes();
const daysFrom = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const today = daysFrom(0);
const undo = (p: Page) => p.getByRole("button", { name: "Undo" }).click();
const says = (p: Page, text: string | RegExp) => expect(p.getByRole("status").filter({ hasText: text })).toBeVisible();
/** The recipes on the page, once it has loaded: a page still loading has none, and must not pass for one that hides them. */
const listed = async (p: Page) => { await expect(p.getByText("Loading", { exact: true })).toHaveCount(0); return [...new Set(await p.locator('main a[href^="/recipe/"]').evaluateAll((xs) => xs.map((x) => x.getAttribute("href")!.slice(8))))]; };
/** Everything the browser received for a page, not only what is visible. */
const source = async (p: Page, url: string) => (await p.request.get(url)).text();

test("1. a new tester signs in, agrees and answers only what is required; it is all there on another phone", async ({ page, browser }) => {
  await page.goto("/recipe/chole");
  await expect(page).toHaveURL(/\/signin\?next=/);
  await page.getByLabel("Username").fill("tester1"); await page.getByLabel("Password", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That username or password doesn’t match.")).toBeVisible();
  await expect(page.getByLabel("Username")).toHaveValue("tester1");
  await signIn(page, "tester1");
  await expect(page).toHaveURL(/\/consent/); // nothing opens before agreeing
  await page.goto("/discover"); await expect(page).toHaveURL(/\/consent/);
  await page.getByRole("button", { name: "I agree" }).click();
  await expect(page.getByRole("heading", { name: "What do you eat?" })).toBeVisible();
  await page.goto("/"); await expect(page).toHaveURL(/\/start\/diet/); // ONB-05
  await page.goto("/start/nutrition"); await expect(page).toHaveURL(/\/start\/diet/); // no jumping ahead
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Choose what you eat to continue.")).toBeVisible();
  await choose(page, "Jain"); await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("checkbox", { name: "Onion" })).toBeChecked(); await expect(page.getByRole("checkbox", { name: "Mushroom" })).not.toBeChecked();
  await page.getByRole("link", { name: "Back" }).click();
  await choose(page, "Vegetarian"); await page.getByRole("button", { name: "Continue" }).click(); // ONB-02: the Jain step goes away
  await expect(page.getByRole("heading", { name: "Any allergies?" })).toBeVisible();
  // PRO-02: an allergy we cannot check is never recorded, and never quietly dropped either.
  const box = page.getByLabel("Something else");
  await box.fill("dragon fruit"); await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/hasn’t been added/)).toBeVisible();
  await page.getByRole("button", { name: "Check" }).click(); await expect(page.getByText("We can’t check recipes for this yet.")).toBeVisible();
  await box.fill("nuts"); await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByRole("checkbox", { name: "Peanuts" })).toBeChecked(); await expect(page.getByRole("checkbox", { name: "Tree nuts" })).toBeChecked();
  await page.reload(); await expect(page.getByRole("checkbox", { name: "Peanuts" })).not.toBeChecked(); // not saved until Continue
  await choose(page, "Peanuts"); await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Foods you never eat" })).toBeVisible();
  await page.goto("/start"); await expect(page).toHaveURL(/\/start\/never/); // ONB-01
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByLabel("Ingredients you dislike").fill("baingan"); await page.getByRole("button", { name: /Brinjal/ }).click();
  await choose(page, "Never show");
  await page.getByLabel("Favourite ingredients").fill("paneer"); await page.getByRole("button", { name: "Paneer" }).first().click();
  await page.getByLabel("Gujarati").selectOption("like");
  await page.getByRole("button", { name: "Continue" }).click();
  await choose(page, "Stove"); await choose(page, "Tawa"); await page.getByRole("button", { name: "More servings" }).click(); await page.getByRole("button", { name: "Continue" }).click();
  await choose(page, "High protein"); await page.getByRole("button", { name: "Continue" }).click();
  const main = page.locator("main");
  await expect(page.getByRole("heading", { name: "Review your profile" })).toBeVisible();
  for (const t of ["Vegetarian", "peanuts", "Brinjal", "Favourites: Paneer", "Likes: Gujarati", "Stove, Tawa", "Usually cooks for 3", "High protein"]) await expect(main).toContainText(t);
  await page.getByRole("link", { name: "Edit allergies" }).click(); await expect(page.getByRole("checkbox", { name: "Peanuts" })).toBeChecked();
  await page.getByRole("button", { name: "Continue" }).click(); await expect(page).toHaveURL(/\/start\/review/);
  await page.getByRole("button", { name: "Finish and see recipes" }).click();
  await expect(page.getByRole("heading", { name: /^Good (morning|afternoon|evening), Asha$/ })).toBeVisible();
  await page.goto("/start/diet"); await expect(page).toHaveURL(/:\d+\/$/);

  const phone = calm(await (await browser.newContext()).newPage());
  await phone.goto("/recipe/gujarati-dal"); await signIn(phone, "tester1"); // NAV-05: back to the link after signing in
  await expect(phone.getByRole("heading", { level: 1 })).toHaveText("Gujarati Dal");
  await phone.goto("/profile"); await expect(phone.locator("main")).toContainText("Brinjal");
  await phone.goto("/profile/settings"); await phone.getByRole("button", { name: "Sign out" }).click(); await expect(phone).toHaveURL(/\/signin/);
  await phone.goto("/cookbook"); await expect(phone).toHaveURL(/\/signin/);
  await page.goto("/cookbook"); await expect(page.getByRole("heading", { name: "Cookbook" })).toBeVisible(); // the first phone stays signed in
});

test("2. adding an allergy blocks saved and planned recipes everywhere", async ({ page }) => {
  await onboard(page, "tester2");
  await page.goto("/recipe/kanda-poha");
  await page.getByRole("button", { name: "Save Kanda Poha" }).click(); await says(page, "Saved to Cookbook");
  await page.getByRole("button", { name: "Add to plan" }).click(); await page.getByRole("dialog").getByRole("button", { name: "Add to plan" }).click(); await says(page, /Added to breakfast, Today/);
  await page.goto("/plan/shopping"); await expect(page.locator("main")).toContainText(/Poha|poha/);
  await page.goto("/profile/edit/allergies"); await choose(page, "Peanuts"); await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("This affects 1 saved recipe and 1 planned dish.");
  await page.getByRole("button", { name: "Cancel" }).click(); await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("checkbox", { name: "Peanuts" })).toBeChecked(); // the choice is still there
  await page.getByRole("button", { name: "Save", exact: true }).click(); await page.getByRole("button", { name: "Save change" }).click();
  await expect(page).toHaveURL(/\/profile$/); await expect(page.locator("main")).toContainText("peanuts");
  await page.goto("/cookbook"); await expect(page.locator("main")).toContainText("Unavailable: doesn’t fit your profile");
  await page.goto("/plan", { waitUntil: "networkidle" }); await page.getByRole("button", { name: /Kanda Poha.*Unavailable/ }).click(); await expect(page.getByRole("dialog")).toContainText("no longer fits your profile"); await expect(page.getByRole("button", { name: "Mark as cooked" })).toHaveCount(0);
  await page.getByRole("link", { name: "See why" }).click();
  await expect(page.getByText("Contains peanuts. You listed peanuts as an allergy.")).toBeVisible(); // SAF-10
  await expect(page.getByRole("button", { name: "I cooked this" })).toHaveCount(0);
  const html = await source(page, "/recipe/kanda-poha");
  const r = recipes.find((x) => x.id === "kanda-poha")!;
  for (const secret of [...r.method, ...r.tips, "Curry leaves"]) expect(html).not.toContain(secret.slice(0, 40)); // SAF-03: not even in the page source
  await page.goto("/plan/shopping"); await expect(page.locator("main")).not.toContainText("Poha");
  await page.goto("/discover?q=poha"); await expect(page.locator("main")).toContainText(/hidden because of your profile/); expect(await listed(page)).not.toContain("kanda-poha");
  const s = await (await page.request.get("/api/suggest?q=kanda")).json() as { recipes: unknown[] }; expect(s.recipes).toEqual([]);
  await page.goto("/recipe/chole"); await expect(page.locator("main")).toContainText("Always check product labels and your kitchen for cross-contact"); // SAF-09
});

for (const [n, who, answers, banned] of [
  [3, "tester3", { diet: "Jain" }, (id: string) => ["onion", "garlic", "potato", "carrot", "egg", "meat", "poultry", "fish", "seafood", "gelatine", "beetroot", "radish", "other_root"].some((t) => ingredients.get(id)!.allTraits.has(t as never))],
  [4, "tester4", { diet: "Vegan", allergies: ["Wheat/gluten", "Soy"] }, (id: string) => { const i = ingredients.get(id)!; return ["dairy", "honey", "egg", "meat", "poultry", "fish", "seafood", "gelatine"].some((t) => i.allTraits.has(t as never)) || ["wheat_gluten", "soy"].some((a) => i.allergens.get(a as never) !== "not_listed"); }],
] as const) {
  test(`${n}. ${JSON.stringify(answers)} never meets a conflicting recipe on any screen`, async ({ page }) => {
    await onboard(page, who, { ...answers, ...("allergies" in answers ? { allergies: [...answers.allergies] } : {}) } as never);
    const bad = new Set(recipes.filter((r) => r.ingredients.some((l) => banned(l.ingredient))).map((r) => r.id));
    expect(bad.size).toBeGreaterThan(10);
    await page.request.get("/kitchen");
    const urls = ["/", "/discover?show=all", "/discover?q=onion", "/discover?q=rice", "/discover?diet=non_vegetarian", "/discover?sort=az", "/kitchen/matches", "/kitchen/quick?with=onion,egg,tomato,rice,chicken&staples=1", `/plan/choose?date=${today}&meal=dinner`, `/plan/choose?date=${today}&meal=breakfast`, `/plan/choose?date=${today}&meal=lunch&tab=search&q=curry`];
    for (const u of urls) { await page.goto(u); expect((await listed(page)).filter((id) => bad.has(id)), u).toEqual([]); }
    for (let i = 0; i < 6; i++) { await page.goto("/discover/surprise"); await page.waitForURL(/pick=/); await page.waitForLoadState(); expect((await listed(page)).filter((id) => bad.has(id))).toEqual([]); }
    // Direct links: every recipe, whichever way the profile falls.
    for (const r of recipes) {
      const html = await source(page, `/recipe/${r.id}`), blocked = html.includes("This recipe doesn’t fit your profile");
      expect(blocked, r.id).toBe(bad.has(r.id));
      if (blocked) expect(html, r.id).not.toContain(r.method[0]!.slice(0, 30));
      else for (const l of r.ingredients) for (const s of l.substitutes) if (banned(s.ingredient)) expect(html, `${r.id}: ${s.ingredient}`).not.toContain(s.effect); // SAF-05
    }
    // Step-by-step cooking has its own address. It must send a blocked recipe back without showing one step.
    for (const r of recipes.filter((x) => bad.has(x.id)).slice(0, 8)) { const html = await source(page, `/recipe/${r.id}/cook`); expect(html, r.id).toContain("This recipe doesn’t fit your profile"); expect(html, r.id).not.toContain(r.method[0]!.slice(0, 30)); }
  });
}

test("5. kitchen: staples, other names, notes, amounts, undo, matches and a one-off list", async ({ page }) => {
  await onboard(page, "tester5", { diet: "Vegetarian" });
  await tab(page, "Kitchen"); await expect(page).toHaveURL(/staples/);
  await expect(page.getByRole("checkbox", { name: "Egg" })).toHaveCount(0); // KIT-05
  await choose(page, "Onion"); await choose(page, "Tomato"); await page.getByRole("button", { name: "Continue to my kitchen" }).click();
  await expect(page.getByText("Your kitchen is empty")).toBeVisible();
  await page.getByRole("button", { name: "Add ingredients" }).click();
  const d = page.getByRole("dialog"), box = d.getByLabel("Ingredient");
  await box.fill("baingan"); await d.getByRole("button", { name: /^Brinjal/ }).click(); await expect(d.getByRole("button", { name: "Set amount for Brinjal" })).toBeVisible();
  await box.fill("pan"); await box.press("Enter"); await expect(d.getByRole("button", { name: "Set amount for Paneer" })).toBeVisible();
  await box.fill("Dragon fruit"); await d.getByRole("button", { name: "Keep it as a note" }).click(); await expect(d).toContainText("not used for matching");
  await d.getByRole("button", { name: "Set amount for Paneer" }).click(); await d.getByLabel("Amount (optional)").fill("0"); await d.getByRole("button", { name: "Save" }).click(); await expect(d).toContainText("Enter an amount above 0");
  await d.getByLabel("Amount (optional)").fill("50"); await d.getByRole("button", { name: "Save" }).click(); await expect(d.getByRole("button", { name: "Set amount for Paneer" })).toBeVisible();
  await box.fill("brinjal"); await d.getByRole("button", { name: /^Brinjal/ }).click(); await expect(d.getByRole("heading", { name: "Brinjal" })).toBeVisible(); // KIT-02: already there, so edit
  await page.goBack(); await expect(d).toBeHidden(); await expect(page).toHaveURL(/\/kitchen$/); // NAV-03
  await expect(page.locator("main")).toContainText("50 g"); await expect(page.locator("main")).toContainText("Dragon fruit");
  await page.getByRole("button", { name: /^Brinjal/ }).click(); await d.getByRole("button", { name: "Remove" }).click(); await says(page, "Brinjal removed"); await expect(page.getByRole("button", { name: /^Brinjal/ })).toHaveCount(0);
  await undo(page); await expect(page.getByRole("button", { name: /^Brinjal/ })).toBeVisible();
  await page.getByRole("button", { name: /^Paneer/ }).click(); await d.getByRole("button", { name: "I’ve finished this" }).click(); await expect(page.getByRole("heading", { name: "Finished" })).toBeVisible();
  await undo(page); await expect(page.getByRole("heading", { name: "Finished" })).toHaveCount(0); await expect(page.locator("main")).toContainText("50 g");
  await page.getByRole("link", { name: "Find recipes with my ingredients" }).click();
  await expect(page.getByText("Using 4 ingredients from your kitchen.")).toBeVisible(); await expect(page.getByText("Assumes basics like salt")).toBeVisible();
  const bharta = page.getByRole("article").filter({ hasText: "Baingan Bharta" }); await expect(bharta).toContainText(/You have \d of \d/); await expect(bharta).toContainText("Missing:");
  await expect(page.getByRole("article").filter({ hasText: "Paneer Bhurji" })).toContainText("You may need more paneer");
  await bharta.getByRole("button", { name: /Add missing/ }).click(); await says(page, "Added to this week’s shopping list");
  await page.goto("/plan/shopping"); await expect(page.locator("main")).toContainText("For Baingan Bharta");
  await page.goto("/kitchen/quick"); await page.getByLabel("What do you want to use?").fill("besan"); await page.getByRole("button", { name: /^Besan/ }).click();
  await expect(page).toHaveURL(/with=besan/); await expect(page.getByRole("heading", { name: "Almost there" })).toBeVisible();
  await page.goto("/kitchen"); await expect(page.locator("main")).not.toContainText("Besan"); // KIT-12
});

test("6. recipe: servings, substitutes, cooking, rating and what was used up", async ({ page }) => {
  await onboard(page, "tester6");
  await page.goto("/kitchen/staples"); await choose(page, "Onion"); await page.getByRole("button", { name: "Continue to my kitchen" }).click(); await expect(page).toHaveURL(/kitchen$/);
  await page.goto("/recipe/chole");
  await expect(page.locator("main")).toContainText("Draft recipe."); await expect(page.locator("li").filter({ hasText: "Chickpeas" }).first()).toContainText("½ cup");
  for (let i = 0; i < 6; i++) await page.getByRole("button", { name: "More servings" }).click();
  await expect(page.locator("li").filter({ hasText: "Chickpeas" }).first()).toContainText("2 cups"); await expect(page.locator("main")).toContainText("Larger batches"); // RCP-05, RCP-07
  await page.getByRole("button", { name: "Add Chickpeas to shopping list" }).click(); await says(page, /Chickpeas added/); await expect(page.locator("li").filter({ hasText: "Chickpeas" }).first()).toContainText("On your list");
  await expect(page.locator("li").filter({ hasText: "2 cups" }).first()).toBeVisible(); // the chosen servings survive the save
  await page.getByRole("button", { name: "I cooked this" }).click();
  const d = page.getByRole("dialog"); await expect(d).toContainText("Marked as cooked."); await d.getByRole("button", { name: "Undo" }).click(); await says(page, "Undone");
  await page.getByRole("button", { name: "I cooked this" }).click(); await d.getByRole("button", { name: "Save rating" }).click(); await expect(d).toContainText("Choose a rating, or skip.");
  await choose(page, "Loved it"); await choose(page, "Too spicy"); await d.getByRole("button", { name: "Save rating" }).click();
  await expect(d.getByRole("heading", { name: "What did you use?" })).toBeVisible(); await d.locator("label").filter({ hasText: "Onion" }).click(); await d.getByRole("button", { name: "Update my kitchen" }).click();
  await says(page, "Kitchen updated"); await expect(page.getByRole("button", { name: "You said: Loved it" })).toBeVisible(); await expect(page.locator("li").filter({ hasText: /Onion/ }).first()).toContainText("Missing");
  await page.getByRole("button", { name: "You said: Loved it" }).click(); await d.getByRole("button", { name: "Remove my rating" }).click(); await expect(page.getByRole("button", { name: "Rate this recipe" })).toBeVisible(); // FBK-01
  await page.goto("/"); expect(await listed(page)).not.toContain("chole"); // REC-04
  await page.goto("/recipe/cabbage-thoran"); const swap = page.getByRole("button", { name: /What else works/ }).first(); await swap.click(); await expect(d.getByRole("heading")).toContainText("Instead of"); await page.keyboard.press("Escape"); await expect(d).toBeHidden(); await expect(swap).toBeFocused();
  await page.goto("/recipe/nope"); await expect(page.getByText("We can’t find that page")).toBeVisible();
});

test("7. plan and shopping: four dishes, moving, replacing, undo, ticking and buying", async ({ page, context, browserName }) => {
  const canRead = browserName === "chromium"; // only Chrome lets a test read what was copied
  if (canRead) await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await onboard(page, "tester7");
  await tab(page, "Plan"); await expect(page.getByRole("heading", { name: /^Today/ })).toBeInViewport();
  const dinner = page.locator("[data-today]").locator("div").filter({ has: page.getByRole("heading", { name: "Dinner" }) }).last().locator("..");
  for (const [q, name] of [["dal tadka", "Dal Tadka"], ["lemon rice", "Lemon Rice"], ["bhindi", "Bhindi"], ["chole", "Punjabi Chole"]] as const) {
    await dinner.getByRole("link", { name: /Add to dinner/ }).click(); await page.getByRole("link", { name: "Search", exact: true }).click();
    await page.getByRole("searchbox", { name: "Search recipes" }).fill(q); await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.waitForURL(/[?&]q=/); await page.waitForLoadState("networkidle"); // a tap in the very moment the results replace the list reaches neither
    await page.getByRole("button", { name: new RegExp(`^Add to dinner: .*${name}`) }).first().click(); await expect(page).toHaveURL(/\/plan(\?week=.*)?$/); await expect(dinner).toContainText(name);
  }
  await expect(dinner).toContainText("Full (4 dishes)"); await expect(dinner.getByRole("link", { name: /Add to dinner/ })).toHaveCount(0); // PLN-03
  const d = page.getByRole("dialog"), order = () => dinner.locator("li button").allInnerTexts().then((x) => x.map((t) => t.split("\n")[0]));
  const before = await order();
  await dinner.getByRole("button", { name: /Lemon Rice/ }).click(); await d.getByRole("button", { name: "More servings" }).click(); await d.getByRole("button", { name: "Save servings" }).click(); await expect(dinner.getByRole("button", { name: /Lemon Rice/ })).toContainText("Serves 3"); await expect(dinner.getByRole("button", { name: /Dal Tadka/ })).toContainText("Serves 2"); // PLN-06
  await dinner.getByRole("button", { name: /Lemon Rice/ }).click(); await d.getByRole("button", { name: "Remove" }).click(); await expect(dinner.getByRole("button", { name: /Lemon Rice/ })).toHaveCount(0); await undo(page); await expect.poll(order).toEqual(before); // back in its place
  await dinner.getByRole("button", { name: /Punjabi Chole/ }).click(); await d.getByRole("button", { name: "Move to…" }).click(); await d.getByLabel("Day").selectOption({ index: 1 }); await choose(page, "Lunch"); await d.getByRole("button", { name: "Move", exact: true }).click(); await says(page, /Moved to lunch, Tomorrow/); expect(await order()).toHaveLength(3);
  await dinner.getByRole("button", { name: /Bhindi/ }).click(); await d.getByRole("link", { name: "Replace" }).click(); await page.getByRole("button", { name: /^Use this instead/ }).first().click(); await expect(page).toHaveURL(/\/plan(\?week=.*)?$/); await expect(dinner.getByRole("button", { name: /Bhindi/ })).toHaveCount(0); await expect.poll(async () => (await order()).length).toBe(3);
  await page.getByRole("link", { name: "Shopping list" }).click();
  const m = page.locator("main"), row = (n: RegExp) => page.locator("main li").filter({ hasText: n }).first(); await expect(row(/Toor dal/)).toContainText("For");
  await row(/Toor dal/).getByRole("checkbox").check(); await page.waitForLoadState("networkidle"); await page.reload(); await expect(row(/Toor dal/).getByRole("checkbox")).toBeChecked();
  await page.getByRole("button", { name: "Add an item" }).click(); await d.getByRole("button", { name: "Add to list" }).click(); await expect(d).toContainText("Type an item"); await d.getByLabel("Item").fill("Foil"); await d.getByLabel("Amount (optional)").fill("1 roll"); await d.getByRole("button", { name: "Add to list" }).click(); await expect(row(/Foil/)).toContainText("1 roll");
  await page.getByRole("button", { name: "Edit Foil" }).click(); await d.getByRole("button", { name: "Remove" }).click(); await expect(row(/Foil/)).toHaveCount(0); await undo(page); await expect(row(/Foil/)).toBeVisible();
  await page.getByRole("button", { name: "Copy list" }).click(); await says(page, "List copied"); if (canRead) { const copied = await page.evaluate(() => navigator.clipboard.readText()); expect(copied).toContain("Foil"); expect(copied).not.toContain("Toor dal"); }
  // A tick made before the page is ready is still saved.
  const ready = await halfLoaded(page, "/plan/shopping"); await row(/Foil/).locator("label").click(); await ready(); await expect(row(/Foil/).getByRole("checkbox")).toBeChecked(); await page.waitForLoadState("networkidle"); await page.reload(); await expect(row(/Foil/).getByRole("checkbox")).toBeChecked();
  // SHP-07: needing more after ticking unticks the item.
  await page.goto("/plan"); await dinner.getByRole("button", { name: /Dal Tadka/ }).click(); for (let i = 0; i < 4; i++) await d.getByRole("button", { name: "More servings" }).click(); await d.getByRole("button", { name: "Save servings" }).click(); await expect(dinner.getByRole("button", { name: /Dal Tadka/ })).toContainText("Serves 6");
  await page.goto("/plan/shopping"); await expect(row(/Toor dal/)).toContainText("Amount changed"); await expect(row(/Toor dal/).getByRole("checkbox")).not.toBeChecked();
  await row(/Toor dal/).getByRole("checkbox").check(); await page.getByRole("button", { name: "Add ticked items to my kitchen" }).click(); await d.getByRole("button", { name: "Add to my kitchen" }).click(); await says(page, "Added to your kitchen"); await expect(m).toContainText(/Already in your kitchen: .*toor dal/);
  await page.goto("/plan"); await dinner.getByRole("button", { name: /Dal Tadka/ }).click(); await d.getByRole("button", { name: "Mark as cooked" }).click(); await expect(d.getByRole("heading", { name: "What did you use?" })).toBeVisible(); await expect(d.getByRole("checkbox", { name: /^Toor dal/ }).first()).toBeAttached(); await d.getByRole("button", { name: "Close" }).click(); await expect(dinner.getByRole("button", { name: /Dal Tadka/ })).toContainText("Cooked"); // KIT-16
  await page.getByRole("link", { name: "Previous week" }).click(); await expect(page.getByText("Past week")).toBeVisible(); await expect(page.getByRole("link", { name: /^Add to/ })).toHaveCount(0); // PLN-09
  await page.goto(`/plan/choose?date=${daysFrom(-23)}&meal=dinner`); await expect(page).toHaveURL(/\/plan$/);
});

test("8. Home, hiding, tabs, Back, settings and feedback", async ({ page }) => {
  await onboard(page, "tester8");
  const first = (await listed(page)).slice(0, 3), names = Object.fromEntries(recipes.map((r) => [r.id, r.name])), lead = names[first[0]!]!;
  await page.reload(); expect((await listed(page)).slice(0, 3)).toEqual(first); // HOM-06
  const all = await listed(page); expect(all.length).toBe(new Set(all).size);
  await page.getByRole("button", { name: `More for ${lead}` }).click(); const d = page.getByRole("dialog");
  await page.goBack(); await expect(d).toBeHidden(); await expect(page).toHaveURL(/:\d+\/$/);
  await page.getByRole("button", { name: `More for ${lead}` }).click(); await d.getByRole("button", { name: /^Not now/ }).click(); await choose(page, "Too long"); await d.getByRole("button", { name: "Hide for 7 days" }).click();
  await expect(page.getByRole("button", { name: `More for ${lead}` })).toHaveCount(0); await undo(page); await expect(page.getByRole("button", { name: `More for ${lead}` })).toBeVisible();
  await page.getByRole("button", { name: `More for ${lead}` }).click(); await d.getByRole("button", { name: /^Never recommend/ }).click(); await expect(page.getByRole("button", { name: `More for ${lead}` })).toHaveCount(0);
  await page.goto("/discover?sort=az"); await expect(page.getByRole("article").filter({ hasText: lead })).toContainText("Hidden by you");
  await page.goto("/profile/hidden"); await page.getByRole("button", { name: `Show again: ${lead}` }).click(); await expect(page.getByText("No hidden recipes")).toBeVisible();
  // NAV-01 and NAV-02
  await page.goto("/discover?sort=az"); await expect(page.locator("main article").nth(8)).toBeVisible(); await page.evaluate(() => window.scrollTo(0, 900)); await page.waitForTimeout(100); await tab(page, "Cookbook"); await expect(page.getByRole("heading", { name: "Cookbook" })).toBeVisible();
  await tab(page, "Discover"); await expect(page).toHaveURL(/sort=az/); await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(900);
  // The same on a slow connection, where the page takes a few seconds to arrive.
  await tab(page, "Cookbook"); await expect(page.getByRole("heading", { name: "Cookbook" })).toBeVisible(); await page.route("**/discover*", async (r) => { await new Promise((ok) => setTimeout(ok, 3000)); await r.continue(); });
  await tab(page, "Discover"); await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 12_000 }).toBe(900); await page.unrouteAll({ behavior: "ignoreErrors" });
  await tab(page, "Discover"); await expect(page).toHaveURL(/\/discover$/);
  // Search, filters and Back
  await page.getByRole("link", { name: /Search recipes/ }).click(); await page.getByRole("searchbox").fill("panner"); await page.getByRole("searchbox").press("Enter"); await expect(page.getByRole("heading", { name: "Results for “panner”" })).toBeVisible(); expect(await listed(page)).toContain("paneer-bhurji");
  await page.getByRole("button", { name: "Filters" }).click(); await expect(d.getByRole("button", { name: /^Show \d+ recipe/ })).toBeVisible(); const counted = page.waitForResponse((r) => r.url().includes("/api/count") && r.url().includes("easy")); await d.locator("label").filter({ hasText: /^Easy/ }).click(); await counted; await page.waitForTimeout(100); const show = d.getByRole("button", { name: /^Show \d+ recipe/ }); const n = Number((await show.innerText()).match(/\d+/)![0]); await show.click(); await expect(page).toHaveURL(/difficulty=easy/); await expect.poll(async () => (await listed(page)).length).toBe(n);
  await page.getByRole("link", { name: "Remove filter: Easy" }).click(); await expect(page).not.toHaveURL(/difficulty/); await page.goBack(); await expect(page).toHaveURL(/difficulty=easy/);
  await page.goto("/discover?q=paneer&cuisine=Japanese"); await expect(page.getByText("No recipes match these filters.")).toBeVisible(); await page.getByRole("link", { name: "Clear all filters" }).click(); await expect(page).not.toHaveURL(/cuisine/); await expect.poll(async () => (await listed(page)).length).toBeGreaterThan(0);
  await page.goto("/discover/surprise"); await page.waitForURL(/pick=/); await page.waitForLoadState(); const seen = new Set<string>(); for (let i = 0; i < 6; i++) { const [id] = await listed(page); expect(seen.has(id!)).toBe(false); seen.add(id!); const was = page.url(); await page.getByRole("link", { name: "Try another" }).click(); await page.waitForURL((u) => u.href !== was && u.search.includes("pick=")); }
  await page.goto("/profile/settings"); await choose(page, "Snacks"); await page.getByRole("button", { name: "More servings" }).click(); await page.getByRole("button", { name: "Save settings" }).click(); await says(page, "Settings saved"); await page.goto("/plan"); await expect(page.locator("[data-today]")).toContainText("Snack"); await page.goto("/recipe/chole"); await expect(page.getByRole("group", { name: "Servings" }).locator("output")).toHaveText("3");
  await page.goto("/profile/settings"); await page.getByRole("button", { name: "Reset learning" }).click(); await d.getByRole("button", { name: "Reset learning" }).click(); await says(page, "Learning reset");
  await page.goto("/profile/feedback"); await page.getByRole("button", { name: "Send feedback" }).click(); await expect(page.getByText("Write a message first")).toBeVisible(); await page.getByLabel("Your message").fill("More dal please"); await choose(page, "5"); await page.getByRole("button", { name: "Send feedback" }).click(); await says(page, "Thank you"); await expect(page.getByLabel("Your message")).toHaveValue("");
});

test("9. a lost connection: nothing typed is lost, failed changes go back, and Try again works", async ({ page, context }) => {
  await onboard(page, "tester9");
  await page.goto("/recipe/chole"); const save = page.getByRole("button", { name: "Save Punjabi Chole" });
  await context.setOffline(true); await expect(page.getByText("No connection. You can keep reading this page.")).toBeVisible();
  await save.click(); await says(page, "No connection. Your change wasn’t saved."); await expect(save).toHaveAttribute("aria-pressed", "false"); // QLT-10
  await context.setOffline(false); await expect(page.getByText("You can keep reading")).toHaveCount(0); await page.getByRole("button", { name: "Try again" }).click(); await says(page, "Saved to Cookbook"); await expect(save).toHaveAttribute("aria-pressed", "true");
  await page.goto("/profile/feedback"); await page.getByLabel("Your message").fill("Typed on a train"); await context.setOffline(true); await page.getByRole("button", { name: "Send feedback" }).click(); await expect(page.getByRole("alert").filter({ hasText: "No connection" })).toBeVisible(); await expect(page.getByLabel("Your message")).toHaveValue("Typed on a train");
  await context.setOffline(false); await page.getByRole("button", { name: "Send feedback" }).click(); await says(page, "Thank you");
  await page.goto("/profile/edit/allergies"); await choose(page, "Milk"); await context.setOffline(true); await page.getByRole("button", { name: "Save", exact: true }).click(); await says(page, "wasn’t saved"); await expect(page.getByRole("checkbox", { name: "Milk" })).toBeChecked(); await context.setOffline(false);
  await page.goto("/profile"); await expect(page.locator("main")).toContainText("No allergies"); // and nothing half-saved

  // Cooking step by step needs no connection once it is open, and a reload does not lose the place.
  const steps = recipes.find((x) => x.id === "matar-pulao")!.method, step = (n: number) => expect(page.getByText(steps[n - 1]!)).toBeVisible();
  await page.goto("/cookbook/cooked"); await expect(page.getByText("Nothing cooked yet")).toBeVisible();
  await page.goto("/recipe/matar-pulao"); await page.getByRole("button", { name: "More servings" }).click();
  await page.getByRole("link", { name: "Cook step by step" }).click(); await expect(page).toHaveURL(/cook\?serves=3$/); await step(1); await expect(page.getByRole("button", { name: "Back a step" })).toBeDisabled(); await page.waitForLoadState("networkidle");
  await context.setOffline(true); await page.getByRole("button", { name: "Next step" }).click(); await step(2); await page.getByRole("button", { name: "Next step" }).click(); await step(3); await page.getByRole("button", { name: "Back a step" }).click(); await step(2);
  await page.getByRole("button", { name: "Ingredients" }).click(); await expect(page.getByRole("dialog")).toContainText("Ingredients for 3"); await expect(page.getByRole("dialog")).toContainText("1 cup Basmati rice"); await page.keyboard.press("Escape");
  await context.setOffline(false); await page.reload(); await step(2);
  for (let n = 3; n <= steps.length; n++) { await page.getByRole("button", { name: "Next step" }).click(); await step(n); }
  await page.getByRole("button", { name: "Finish" }).click(); await expect(page.getByRole("dialog", { name: "Did you cook it?" })).toBeVisible(); await page.keyboard.press("Escape"); await expect(page.getByRole("dialog")).toBeHidden(); await step(steps.length); // a slip leaves everything as it was
  await page.getByRole("button", { name: "Finish" }).click(); await page.getByRole("button", { name: "Yes, I cooked this" }).click(); await choose(page, "Loved it"); await page.getByRole("button", { name: "Save rating" }).click(); await says(page, "Rating saved"); await expect(page).toHaveURL(/\/recipe\/matar-pulao$/); await page.waitForLoadState("networkidle");
  await page.goto("/cookbook"); await page.getByRole("link", { name: "Recipes you’ve cooked" }).click(); await expect(page.locator("main")).toContainText("Matar Pulao"); await expect(page.locator("main")).toContainText("Cooked today · You loved it");
  // Closing the rating also ends the cooking, so that Finish cannot count the same meal twice.
  await page.goto("/recipe/matar-pulao/cook"); await page.waitForLoadState("networkidle"); while (await page.getByRole("button", { name: "Next step" }).count()) await page.getByRole("button", { name: "Next step" }).click();
  await page.getByRole("button", { name: "Finish" }).click(); await page.getByRole("button", { name: "Yes, I cooked this" }).click(); await expect(page.getByRole("dialog")).toContainText("Marked as cooked"); await page.getByRole("button", { name: "Close" }).click(); await expect(page).not.toHaveURL(/\/cook$/);
});

test("11. Back always leads somewhere sensible, however the page was reached", async ({ page }) => {
  await onboard(page, "walker"); const back = page.getByRole("button", { name: "Back" }), d = page.getByRole("dialog"), at = () => new URL(page.url()).pathname + new URL(page.url()).search;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  // Opened from a link in a chat: Back opens the page above it and never closes Fickle.
  const fresh = await page.context().newPage(); await fresh.goto("/recipe/chole"); await fresh.waitForLoadState("networkidle"); await fresh.getByRole("button", { name: "Back" }).click(); await expect(fresh).toHaveURL(/\/discover$|:\d+\/$/); await fresh.close();
  // The same on phones whose browser cannot say what Back would do.
  const older = await page.context().newPage(); await older.addInitScript(() => Object.defineProperty(window, "navigation", { value: undefined })); await older.goto("/recipe/chole"); await older.waitForLoadState("networkidle");
  await older.getByRole("link", { name: "Cook step by step" }).click(); await older.waitForURL(/cook/); await older.goBack(); await older.waitForURL(/chole$/); await older.getByRole("button", { name: "Back" }).click(); await expect(older).toHaveURL(/\/discover$|:\d+\/$/); await older.close();
  // Cook step by step and back twice returns to where the recipe was opened, with the servings kept.
  await page.goto("/discover?sort=az"); await page.getByRole("link", { name: /Lemon Rice/ }).first().click(); await page.waitForURL(/recipe\/lemon-rice/); await page.getByRole("button", { name: "More servings" }).click();
  await page.getByRole("link", { name: "Cook step by step" }).click(); await page.waitForURL(/cook/); await page.goBack(); await expect(page.getByRole("group", { name: "Servings" }).locator("output")).toHaveText("3");
  await back.click(); await expect(page).toHaveURL(/sort=az/);
  // Jumping around inside a page is not a step of its own.
  await page.goto("/profile"); await tab(page, "Plan"); await expect(page.locator("[data-today]")).toBeVisible(); const before = await page.evaluate(() => history.length);
  await page.locator(`a[href="#day-${today}"]`).click(); await expect(page.locator(`#day-${today}`)).toBeInViewport(); expect(await page.evaluate(() => history.length)).toBe(before);
  // Adding a dish returns to the plan it was opened from, and the finished chooser is not waiting behind Back.
  await page.locator("[data-today]").getByRole("link", { name: /Add to dinner/ }).click(); await page.waitForURL(/choose/); await page.getByRole("link", { name: "Search", exact: true }).click(); await page.waitForURL(/tab=search/);
  await page.getByRole("searchbox").fill("panner"); await page.getByRole("button", { name: "Search", exact: true }).click(); await expect(page.getByText(/^\d+ recipes?/)).toBeVisible();
  await page.getByRole("button", { name: /^Add to dinner: / }).first().click(); await expect(page).toHaveURL(/\/plan(\?week=.*)?$/); await expect(page.locator("[data-today]").getByRole("button", { name: /Paneer/ })).toBeVisible(); await expect(page.locator("[data-today]")).toBeInViewport();
  // Saving a profile answer does the same.
  await page.goto("/profile"); await page.locator('a[href="/profile/edit/never"]').click(); await page.waitForURL(/edit/); await choose(page, "Alcohol"); await page.getByRole("button", { name: "Save", exact: true }).click(); await page.getByRole("button", { name: "Save change" }).click(); await expect(page).toHaveURL(/\/profile$/); await expect(page.locator("main")).toContainText("Alcohol");
  await page.goBack(); expect(at()).not.toContain("edit");
  // Back returns to the same place on the page, not to the top.
  await page.waitForLoadState("networkidle"); await page.goto("/discover?show=all"); const far = page.getByRole("link", { name: /Upma/ }).first(); await far.scrollIntoViewIfNeeded(); const y = await page.evaluate(() => scrollY); expect(y).toBeGreaterThan(500);
  // Also when going back at once, while the recipe is still settling.
  for (let i = 0; i < 3; i++) { await far.click(); await page.waitForURL(/recipe/); await page.evaluate(() => history.back()); await page.waitForURL(/show=all/); await page.waitForTimeout(700); await expect.poll(() => page.evaluate(() => Math.round(scrollY / 100))).toBe(Math.round(y / 100)); }
  // Dates that do not exist, or cannot be planned, lead to the plan.
  for (const date of ["2026-99-99", "2020-01-01", "2099-01-01", "x"]) { await page.goto(`/plan/choose?date=${date}&meal=dinner`); await expect(page).toHaveURL(/\/plan$/); }
  await expect(d).toHaveCount(0);
});

test("10. every screen: accessible, fits 360 px, and works at 200% text size", async ({ page }) => {
  test.setTimeout(240_000); // dozens of screens, each checked three ways
  const errors: string[] = []; page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const check = async (name: string, axe = true) => {
    await page.evaluate(() => window.scrollTo(0, 0)); // nothing half-hidden behind a bar
    if (axe) { const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze(); expect.soft(violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.html.slice(0, 160)).join(" | ")}`), name).toEqual([]); }
    // The last round stands in for a design with bigger, rounder pieces, so that restyling cannot break a layout.
    const bigger = { "--text-body": "1.0625rem", "--text-title": "1.25rem", "--text-heading": "1.875rem", "--font-weight-semibold": "700", "--font-heading": "Georgia, serif", "--radius-control": "999px", "--radius-card": "1.75rem" };
    for (const [size, look] of [["100%", {}], ["200%", {}], ["200% in a bigger design", bigger]] as const) {
      await page.evaluate(([s, l]) => { const e = document.documentElement.style; e.fontSize = s; for (const [k, v] of Object.entries(l as Record<string, string>)) e.setProperty(k, v); }, [size.split(" ")[0]!, look] as const);
      const wide = await page.evaluate(() => { const w = document.documentElement.clientWidth; return document.documentElement.scrollWidth > w ? [...document.querySelectorAll("main *, dialog[open] *, nav *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > w + 1 && !e.closest(".overflow-x-auto"); }).slice(0, 3).map((e) => e.outerHTML.slice(0, 160)) : []; });
      expect.soft(wide, `${name} at ${size} is too wide`).toEqual([]);
    }
    await page.evaluate(() => { document.documentElement.removeAttribute("style"); });
    const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("button, a[href], input, select, summary")].filter((e) => e.checkVisibility() && !e.closest("dialog:not([open])")).map((e) => {
      const box = (e.matches("input") && e.closest("label")) || e, r = box.getBoundingClientRect(), after = getComputedStyle(e, "::after"); return { e, h: after.position === "absolute" ? 99 : r.height, w: after.position === "absolute" ? 99 : r.width };
    }).filter((x) => x.h && (x.h < 43.5 || x.w < 43.5)).map((x) => `${x.w.toFixed(0)}x${x.h.toFixed(0)} ${x.e.outerHTML.slice(0, 120)}`)); // QLT-04
    expect.soft(small, `${name}: small targets`).toEqual([]);
  };
  await page.goto("/signin"); await check("signin"); await signIn(page, "tester10"); await expect(page.getByRole("heading", { name: "Before you start" })).toBeVisible(); await check("consent"); await page.getByRole("button", { name: "I agree" }).click();
  for (const [title, answer] of [["What do you eat?", "Jain"], ["Your Jain exclusions", ""], ["Any allergies?", "Mustard"], ["Foods you never eat", "Mushroom"], ["What do you like?", ""], ["How do you cook?", "Stove"], ["Any nutrition preference?", "Balanced"]] as const) {
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible(); if (answer) await choose(page, answer); await check(title); await page.getByRole("button", { name: /Continue|Confirm my exclusions/ }).click();
  }
  await expect(page.getByRole("heading", { name: "Review your profile" })).toBeVisible(); await check("review"); await page.getByRole("button", { name: "Finish and see recipes" }).click(); await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await page.goto("/kitchen"); await page.waitForURL(/staples/); await page.waitForLoadState("networkidle"); await check("staples"); await choose(page, "Rice"); await page.getByRole("button", { name: "Continue to my kitchen" }).click(); await expect(page).toHaveURL(/kitchen$/);
  await page.goto(`/plan/choose?date=${today}&meal=lunch`); await page.getByRole("button", { name: /^Add / }).first().click(); await expect(page).toHaveURL(/\/plan(\?week=.*)?$/);
  await page.goto("/recipe/moong-dal-khichdi"); await page.getByRole("button", { name: "Save Moong Dal Khichdi" }).click(); await says(page, "Saved");
  for (const u of ["/", "/discover", "/discover/search?q=dal", "/discover?meal=breakfast&difficulty=easy", "/discover?q=zzzz", "/discover/surprise", "/kitchen", "/kitchen/matches", "/kitchen/quick?with=besan,curd", "/recipe/moong-dal-khichdi", "/recipe/chole", "/plan", `/plan?week=${daysFrom(-10)}`, `/plan/cook?date=${today}&meal=lunch`, "/plan/shopping", `/plan/choose?date=${today}&meal=dinner&tab=search`, "/design", "/cookbook", "/cookbook/cooked", "/recipe/chole/cook", "/profile", "/profile/edit/tastes", "/profile/hidden", "/profile/settings", "/profile/feedback", "/profile/privacy", "/nowhere"]) { await page.goto(u); if (u === "/discover/surprise") await page.waitForURL(/pick=/); await page.waitForLoadState("networkidle"); await check(u); }
  await page.goto("/recipe/moong-dal-khichdi"); for (const b of ["Add to plan", "Rate this recipe", "Add a note"]) { await page.getByRole("button", { name: b }).click(); await check(b); await page.keyboard.press("Escape"); await expect(page.getByRole("dialog")).toBeHidden(); }
  await page.goto("/discover"); await page.getByRole("button", { name: "Filters" }).click(); await expect(page.getByRole("button", { name: /^Show \d+/ })).toBeVisible(); await check("filters");
  expect(errors.filter((e) => !/404/.test(e))).toEqual([]);
});
