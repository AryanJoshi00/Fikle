/**
 * Photographs every screen at phone size, as a reference for Figma and to compare before and after a design change.
 *   npm run screens
 * Open review/screens/index.html afterwards. Nothing here is saved to GitHub. It uses made-up data of its own.
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "@playwright/test";

const OUT = "review/screens", DATA = ".data/screens", PORT = 3298, AT = `http://localhost:${PORT}`, NEXT = "node_modules/next/dist/bin/next";
const { accounts } = JSON.parse(readFileSync("db/local-accounts.json", "utf8")) as { accounts: { username: string; password: string }[] };
const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

console.log("Building the app first, so the pictures show the newest version.");
if (spawnSync(process.execPath, [NEXT, "build"], { stdio: ["ignore", "ignore", "inherit"] }).status !== 0) { console.error("The app could not be built."); process.exit(1); }
for (const d of [OUT, DATA]) rmSync(d, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const app = spawn(process.execPath, [NEXT, "start", "-p", String(PORT), "-H", "localhost"], { env: { ...process.env, FICKLE_DATA_DIR: DATA, DATABASE_URL: "" }, stdio: "ignore" });
const stop = () => { try { if (process.platform === "win32") execFileSync("taskkill", ["/pid", String(app.pid), "/T", "/F"], { stdio: "ignore" }); else app.kill(); } catch { /* already stopped */ } };

const shots: { file: string; id: string; name: string }[] = [];
let page: Page;
/** `whole` takes the full length of the page. Sheets are taken as they appear on the phone. */
const shot = async (id: string, name: string, whole = true) => {
  await page.waitForLoadState("networkidle"); await page.evaluate(async () => { await document.fonts.ready; if (!document.querySelector("dialog[open]")) { window.scrollTo(0, 0); (document.activeElement as HTMLElement | null)?.blur(); } }); await page.waitForTimeout(120);
  // As tall as the page itself, so that bars at the bottom of the screen land at the bottom of the picture.
  if (whole) await page.setViewportSize({ width: 390, height: Math.max(844, await page.evaluate(() => document.documentElement.scrollHeight)) });
  const file = `${id}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.png`;
  await page.screenshot({ path: `${OUT}/${file}`, fullPage: whole }); if (whole) await page.setViewportSize({ width: 390, height: 844 }); shots.push({ file, id, name });
};
const go = (path: string) => page.goto(AT + path);
const tap = (name: string | RegExp) => page.getByRole("button", { name }).first().click();
const pick = (t: string) => page.locator("main label").filter({ hasText: new RegExp(`^${t}`) }).first().click();
const title = (name: string) => page.getByRole("heading", { level: 1, name }).waitFor();
const closeSheet = async () => { await page.keyboard.press("Escape"); await page.locator("dialog[open]").waitFor({ state: "detached" }).catch(() => {}); await page.waitForTimeout(150); };

let failed = false;
const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
try {
  for (let i = 0; ; i++) { try { if ((await fetch(`${AT}/api/ping`)).ok) break; } catch { /* starting */ } if (i > 120) throw new Error("the app did not start"); await new Promise((r) => setTimeout(r, 250)); }
  page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, timezoneId: "Asia/Kolkata", locale: "en-IN", reducedMotion: "reduce" })).newPage();
  page.setDefaultTimeout(10_000);
  const me = accounts[0]!;
  await go("/signin"); await shot("A1", "Sign in");
  await page.getByLabel("Username").fill(me.username); await page.getByLabel("Password", { exact: true }).fill(me.password); await tap("Sign in"); await title("Before you start"); await shot("A2", "Pilot notice");
  await tap("I agree"); await title("What do you eat?"); await pick("Jain"); await shot("O1", "What do you eat"); await tap("Continue"); await title("Your Jain exclusions"); await shot("O2", "Jain exclusions");
  await page.getByRole("link", { name: "Back" }).click(); await title("What do you eat?"); await pick("Vegetarian"); await tap("Continue"); await title("Any allergies?"); await pick("Peanuts"); await shot("O3", "Allergies");
  await tap("Continue"); await title("Foods you never eat"); await pick("Mushroom"); await shot("O4", "Foods you never eat"); await tap("Continue"); await title("What do you like?"); await shot("O5", "Your tastes"); await tap("Skip");
  await title("How do you cook?"); await shot("O6", "Kitchen and cooking style"); await tap("Skip"); await title("Any nutrition preference?"); await shot("O7", "Nutrition"); await tap("Skip"); await title("Review your profile"); await shot("O8", "Review your profile");
  await tap("Finish and see recipes"); await page.getByRole("navigation", { name: "Main" }).waitFor();

  await go("/kitchen"); await page.waitForURL(/staples/); await shot("K2", "Staples checklist"); await page.waitForLoadState("networkidle"); await tap("Continue to my kitchen"); await page.waitForURL(/kitchen$/); await shot("K1", "My kitchen, empty");
  await go("/cookbook"); await shot("C1", "Cookbook, empty"); await go("/plan"); await shot("P1", "Weekly plan, empty");
  await go("/kitchen/staples"); await page.waitForLoadState("networkidle"); for (const x of ["Rice", "Onion", "Tomato", "Toor dal", "Garlic", "Green chilli", "Curd"]) await pick(x); await tap(/^Save/); await page.waitForURL(/kitchen$/);
  await page.waitForLoadState("networkidle"); await tap("Add ingredients"); for (const x of ["paneer", "potato", "cabbage"]) { const f = page.getByRole("dialog").getByLabel("Ingredient"); await f.fill(x); await f.press("Enter"); await page.waitForTimeout(300); } await shot("K3", "Add ingredient", false); await closeSheet(); await go("/kitchen"); await shot("K1", "My kitchen");
  await page.locator("main").getByRole("button", { name: /^Paneer/ }).first().click(); await shot("K4", "Edit ingredient", false); await closeSheet();
  await go("/kitchen/matches"); await shot("K5", "What you can make"); await go("/kitchen/quick?with=besan,curd"); await shot("K6", "One-time ingredient search");

  await go("/"); await shot("H1", "Home"); await tap(/^More for/); await shot("H2", "Recipe options", false); await closeSheet();
  await go("/now"); await shot("N1", "Which meal"); await go("/now?meal=dinner"); await shot("N2", "What to use"); await go("/now?meal=dinner&use=any"); await shot("N3", "One dish at a time", false); await tap("Not this"); await page.waitForTimeout(400); await shot("N3", "Why not", false); await tap("Like"); await page.waitForTimeout(400); await shot("N3", "Liked", false);
  await go("/now?meal=breakfast&use=have"); await shot("N3", "From my kitchen", false); await go("/recipe/paneer-bhurji/similar"); await shot("R8", "Something similar"); await go("/kitchen/leftovers?with=cooked_rice,cooked_vegetables"); await shot("K7", "Use my leftovers");
  await go("/kitchen"); await page.waitForLoadState("networkidle"); await page.locator("main").getByRole("button", { name: /^Paneer/ }).first().click(); await page.getByLabel("Use by").fill(today); await tap("Save"); await page.getByRole("dialog").waitFor({ state: "detached" }).catch(() => {}); await go("/kitchen"); await shot("K1", "My kitchen, something to use soon");
  await go("/discover"); await shot("D1", "Discover"); await go("/discover/search?q=dal"); await shot("D2", "Search in progress", false); await go("/discover?q=dal"); await shot("D3", "Results"); await go("/discover?q=zzzz"); await shot("D3", "No results");
  await go("/discover"); await page.waitForLoadState("networkidle"); await tap("Filters"); await page.getByRole("button", { name: /^Show \d+/ }).waitFor(); await shot("D4", "Filters", false); await closeSheet(); await go("/discover/surprise"); await page.waitForURL(/pick/); await shot("D5", "Surprise me");

  await go("/recipe/paneer-bhurji"); await shot("R1", "Recipe page"); await go("/recipe/kanda-poha"); await shot("R2", "Recipe unavailable");
  await go("/recipe/cabbage-thoran"); await page.waitForLoadState("networkidle"); await tap(/What else works/); await shot("R3", "Substitutions", false); await closeSheet();
  await go("/recipe/paneer-bhurji"); await page.waitForLoadState("networkidle"); await tap("Rate this recipe"); await shot("R4", "Rate this recipe", false); await closeSheet(); await tap("Add to plan"); await shot("R5", "Add to plan", false); await closeSheet();
  await tap(/^Save Paneer/); await tap("I cooked this"); await page.getByRole("dialog").locator("label").filter({ hasText: "Loved it" }).click(); await tap("Save rating"); await page.getByRole("heading", { name: "What did you use?" }).waitFor(); await shot("R6", "What did you use", false); await closeSheet();
  await go("/recipe/paneer-bhurji/cook"); await page.waitForLoadState("networkidle"); while (!(await page.getByRole("button", { name: /^Start .* timer$/ }).count())) await tap("Next step"); await tap(/^Start .* timer$/); await shot("R7", "Cook step by step", false);
  while (await page.getByRole("button", { name: "Next step" }).count()) await tap("Next step"); await tap("Finish"); await shot("R7", "Finish cooking", false); await closeSheet();

  for (const [q, m] of [["paneer", "lunch"], ["dal", "dinner"], ["sabzi", "dinner"]] as const) { await go(`/plan/choose?date=${today}&meal=${m}&tab=search&q=${q}`); await page.waitForLoadState("networkidle"); await tap(/^Add to/); await page.waitForURL(/week=/); }
  await go(`/plan/cook?date=${today}&meal=dinner`); await shot("P6", "Cook a meal together");
  await go(`/plan/choose?date=${today}&meal=dinner`); await shot("P2", "Choose a recipe"); await go("/plan"); await shot("P1", "Weekly plan"); await page.locator("[data-today] li button").first().click(); await shot("P3", "Planned dish options", false); await closeSheet();
  await go("/plan/week"); await shot("P7", "Plan my week"); await page.waitForLoadState("networkidle"); await pick("Next week"); await tap("Suggest my meals"); await page.waitForURL(/plan\?week=/); await shot("P1", "Weekly plan, suggested"); await go("/"); await shot("H1", "Home, later on");
  await go("/recipe/rajma-chawal"); await shot("R1", "Recipe that needs soaking");
  await go("/plan/shopping"); await page.waitForLoadState("networkidle"); await page.locator("main li").getByRole("checkbox").first().check(); await shot("P4", "Shopping list"); await tap("Add an item"); await shot("P5", "Add shopping item", false); await closeSheet();
  for (const r of ["palak-paneer", "gujarati-dal"]) { await go(`/recipe/${r}`); await page.waitForLoadState("networkidle"); await tap(/^Save /); await page.waitForTimeout(400); }
  await go("/cookbook"); await shot("C1", "Cookbook"); await go("/cookbook/cooked"); await shot("C2", "Recipes you have cooked");
  for (const [id, name, path] of [["M1", "Profile", "/profile"], ["M2", "Edit a profile section", "/profile/edit/allergies"], ["M3", "Hidden recipes", "/profile/hidden"], ["M4", "Settings", "/profile/settings"], ["M6", "Send feedback", "/profile/feedback"], ["M7", "Privacy and about", "/profile/privacy"], ["X4", "Page not found", "/no-such-page"], ["Z", "All design pieces", "/design"]] as const) { await go(path); await shot(id, name); }
  await go("/profile/settings"); await page.waitForLoadState("networkidle"); await tap("Reset learning"); await shot("M5", "Confirm an action", false); await closeSheet();
} catch (e) { failed = true; console.error(`Stopped after ${shots.at(-1)?.name ?? "nothing"}: ${e instanceof Error ? e.message.split("\n").slice(0, 3).join(" ") : "unknown problem"}`); } finally { await browser.close(); stop(); }

shots.sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(`${OUT}/index.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><title>Fickle screens</title><style>body{font:16px/1.5 system-ui,sans-serif;margin:2rem;background:#eee}ul{display:flex;flex-wrap:wrap;gap:2rem;list-style:none;padding:0;align-items:flex-start}img{width:390px;border:1px solid #bbb;background:#fff;display:block}</style><h1>Fickle screens</h1><p>${shots.length} pictures at phone size, 390 px wide. The codes match section 4.2 of the PRD. Drag any picture into Figma.</p><ul>${shots.map((s) => `<li><h2>${s.id} ${s.name}</h2><a href="${s.file}"><img src="${s.file}" alt="${s.name}" loading="lazy"></a></li>`).join("")}</ul></html>`);
console.log(`${shots.length} pictures in ${OUT}. Open ${OUT}/index.html to see them all.`);
process.exit(failed ? 1 : 0);
