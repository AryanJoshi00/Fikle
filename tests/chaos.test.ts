import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { loadAllRecipes } from "../src/catalogue.ts";
import { addDays, weekStart } from "../src/domain/dates.ts";
import { buildHome, surpriseMe } from "../src/domain/home.ts";
import { MAX_DISHES, planSuggestions, planWeek } from "../src/domain/plan.ts";
import { kitchenResults } from "../src/domain/ranking.ts";
import { assess } from "../src/domain/safety.ts";
import { search } from "../src/domain/search.ts";
import { copyText } from "../src/domain/shopping.ts";
import { ALLERGENS, JAIN_SUGGESTED, MEALS } from "../src/domain/vocabulary.ts";
import { createAccount } from "../src/server/accounts.ts";
import { asAccount, migrate, openLocal, type Db } from "../src/server/db.ts";
import type { Ctx } from "../src/server/service.ts";
import { load } from "../src/server/store.ts";
import { shoppingList } from "../src/server/service.ts";
import { startAhead } from "../src/domain/ahead.ts";
import { amountsUsed } from "../src/domain/using.ts";
import { leftToCook } from "../src/domain/plan.ts";
import type { Result } from "../src/ui/result.ts";
import { catalogue } from "./helpers.ts";

/**
 * Many people pressing things at random, and sending broken requests, through the real actions.
 * Whatever happens, their records must stay readable and nothing that conflicts with a profile may be offered.
 */
let current: Ctx;
vi.mock("../src/server/app.ts", () => ({ contextIf: async () => current, getDb: async () => current.db, isOnline: () => false, sessionCookie: () => "fickle" }));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, redirect: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => new Map(), headers: async () => new Map() }));
const food = await import("../src/actions/food.ts");
const account = await import("../src/actions/account.ts");

const c = catalogue(loadAllRecipes());
const recipes = c.recipes.map((r) => r.id), foods = c.ingredients.all().map((i) => i.id);
const TODAY = "2026-12-24", NOW = Date.UTC(2026, 11, 24, 6);
const JUNK: unknown[] = [undefined, null, "", " ", "x".repeat(5000), -1, 0, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 1e300, true, {}, [], [null], "__proto__", "constructor", "toString", "2026-02-31", "0000-00-00",
  "'; drop schema fickle cascade; --", "<script>alert(1)</script>", "🥕", "\u0000", "\ud800", { __proto__: { a: 1 } }, { name: null, ticked: "yes" }, { name: "Milk", ticked: "yes" }, { ingredient: "paneer", quantity: "2" }, [[[]]], "प्याज"];

/** Repeatable randomness, so a failure can be run again. */
function dice(seed: number) {
  let a = seed;
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!;
  return { next, pick, some: <T,>(xs: readonly T[], n: number): T[] => Array.from({ length: Math.floor(next() * (n + 1)) }, () => pick(xs)) };
}
type Dice = ReturnType<typeof dice>;

let db: Db;
beforeAll(async () => { db = await openLocal(); await migrate(db); }, 40_000);
afterAll(() => db.close());

const profile = (d: Dice, step: string): unknown => ({
  diet: () => d.pick([{ pattern: "vegetarian" }, { pattern: "vegan" }, { pattern: "eggetarian" }, { pattern: "pescatarian" }, { pattern: "non_vegetarian" }, { pattern: "custom", exclude: ["fish"] }]),
  jain: () => ({ exclusions: d.some(JAIN_SUGGESTED, 8).map((trait) => ({ trait })) }),
  allergies: () => (d.next() < 0.4 ? { answer: "none" } : { answer: "some", allergens: [d.pick(ALLERGENS)], ingredients: d.some(foods, 2) }),
  never: () => d.some(foods, 3).map((ingredient) => ({ ingredient })),
  tastes: () => ({ favourites: d.some(foods, 3), showLess: [], neverShow: d.some(foods, 1), cuisines: {} }),
  cooking: () => ({ equipment: d.next() < 0.5 ? null : ["stove"], difficulty: null, style: null, spice: d.pick(["none", "mild", "medium", "hot", null]), servings: 1 + Math.floor(d.next() * 12) }),
  nutrition: () => ({ tag: null }),
} as Record<string, () => unknown>)[step]!();
const STEPS = ["diet", "allergies", "never", "tastes", "cooking", "nutrition"];

interface Seen { dishes: string[]; own: string[]; events: string[]; removed: unknown[]; used: unknown[] }
/** Every action a screen can call, with sensible values. */
const moves = (d: Dice, s: Seen): [string, (...a: never[]) => Promise<Result<unknown>>, unknown[]][] => {
  const day = addDays(TODAY, Math.floor(d.next() * 34) - 3), week = weekStart(addDays(TODAY, 7 * Math.floor(d.next() * 5))), n = 1 + Math.floor(d.next() * 12);
  const r = d.pick(recipes), f = d.pick(foods), dish = d.pick(s.dishes) ?? "none", own = d.pick(s.own) ?? "none", yes = d.next() < 0.5, step = d.pick(STEPS);
  const amount = d.next() < 0.4 ? undefined : { quantity: Math.ceil(d.next() * 900), unit: d.pick(["g", "piece", "ml", "cup"]) };
  return [
    ["saveRecipe", food.saveRecipeAction, [r]], ["unsaveRecipe", food.unsaveRecipeAction, [r]], ["restoreSaved", food.restoreSavedAction, [r, NOW - 1000]],
    ["notNow", food.notNowAction, [r, "too_long"]], ["undoNotNow", food.undoNotNowAction, [r]], ["neverRecommend", food.neverRecommendAction, [r, yes]],
    ["rate", food.rateAction, [r, d.pick(["loved", "liked", "okay", "not_liked", null]), "too_spicy"]], ["cooked", food.cookedAction, [r, n]], ["noteOnRecipe", food.noteOnRecipeAction, [r, d.pick(["Less salt", "", "Kids liked it\nTwice"])]], ["undoCooked", food.undoCookedAction, [d.pick(s.events) ?? crypto.randomUUID()]],
    ["addIngredient", food.addIngredientAction, [d.pick([f, "Paneer", "dragon fruit", "नमक"]), amount]], ["addMany", food.addManyAction, [d.some(foods, 6)]], ["editIngredient", food.editIngredientAction, [f, amount]],
    ["finishIngredient", food.finishIngredientAction, [f, yes]], ["removeIngredient", food.removeIngredientAction, [f]], ["restoreIngredient", food.restoreIngredientAction, [{ ingredient: f, ...amount }]],
    ["addNote", food.addNoteAction, ["dragon fruit"]], ["removeNote", food.removeNoteAction, ["dragon fruit"]], ["chooseStaples", food.chooseStaplesAction, [d.some(foods, 8)]], ["used", food.usedAction, [{ recipe: r, servings: n, amounts: d.some(foods, 3).map((ingredient) => ({ ingredient, quantity: amount?.quantity ?? 1, unit: "g" })), finished: d.some(foods, 4) }]], ["undoUsed", food.undoUsedAction, [d.pick(s.used)]],
    ["planDish", food.planDishAction, [day, d.pick(MEALS), r, n]], ["planDish again", food.planDishAction, [TODAY, "dinner", r, n]], ["planMeal", food.planDishAction, [day, d.pick(MEALS), r, n, d.some(recipes, 3)]], ["undoPlanned", food.undoPlannedAction, [s.dishes.slice(0, Math.floor(d.next() * 3))]], ["startedAhead", food.startedAheadAction, [dish, yes]], ["replacePlanned", food.replacePlannedAction, [dish, r]], ["movePlanned", food.movePlannedAction, [dish, day, d.pick(MEALS)]],
    ["servePlanned", food.servePlannedAction, [dish, n]], ["removePlanned", food.removePlannedAction, [dish]], ["undoRemovePlanned", food.undoRemovePlannedAction, [d.pick(s.removed)]], ["cookPlanned", food.cookPlannedAction, [dish, yes]],
    ["tick", food.tickAction, [week, f, yes]], ["tickOwn", food.tickOwnAction, [week, own, yes]], ["saveOwn", food.saveOwnAction, [week, yes ? own : undefined, { name: "Soap", amount: "2" }]], ["removeOwn", food.removeOwnAction, [week, own]],
    ["restoreOwn", food.restoreOwnAction, [week, { id: own, name: "Soap", amount: "2 bars", category: "Other", ticked: yes }]], ["removeAdded", food.removeAddedAction, [week, f]], ["restoreAdded", food.restoreAddedAction, [week, [{ recipeId: r, ingredient: f, servings: n }]]], ["addMissing", food.addMissingAction, [r, d.some(foods, 30), n]], ["bought", food.boughtAction, [week]],
    ["settings", food.settingsAction, [yes ? { servings: n } : { extraMeals: ["snack"] }]], ["resetLearning", food.resetLearningAction, []], ["feedback", food.feedbackAction, [{ type: "idea", message: "Hi", score: 4, screen: "/" }]],
    ["findAllergy", account.findAllergyAction, ["nuts"]], ["editProfile", account.editProfileAction, [step, profile(d, step), yes]], ["becomeJain", account.becomeJainAction, [profile(d, "jain"), yes]],
  ] as never;
};

const GENERAL = "Something went wrong. Your change wasn’t saved.";
async function check(x: Ctx, note: string): Promise<Seen> {
  const { d, lists } = await asAccount(db, x.accountId, async (q) => {
    const d = await load(q, c), lists = [];
    for (let i = 0; i < 5; i++) lists.push((await shoppingList(q, x, d, addDays(weekStart(TODAY), 7 * i))));
    return { d, lists };
  }).catch((e) => { throw new Error(`Records can't be read after ${note}: ${String(e)}`); });
  const blocked = new Set(c.recipes.filter((r) => assess(r, d.person.safety, c.ingredients).status === "blocked").map((r) => r.id));
  const home = buildHome(d.person, c, x.clock, d.homeOrder), kitchen = kitchenResults(d.person, c);
  const offered = [home.lead, ...home.collections.flatMap((y) => y.recipes), ...kitchen.make_it_now, ...kitchen.almost_there, ...kitchen.needs_shopping, ...search(d.person, c, "", {}, "recommended").results,
    ...planSuggestions(d.plan, TODAY, "dinner", d.person, c), surpriseMe(d.person, c, NOW)?.pick].flatMap((y) => (y ? [y.recipe.id] : []));
  expect(offered.filter((id) => blocked.has(id)), note).toEqual([]);
  const names = new Map(c.recipes.map((r) => [r.name, r.id]));
  for (const { list } of lists) {
    copyText(list);
    for (const i of [...list.main.flatMap((g) => g.items), ...list.pleaseCheck, ...list.makeSureYouHave]) {
      expect(i.recipes.filter((r) => blocked.has(names.get(r)!)), note).toEqual([]);
      expect(Number.isFinite(i.grams) && i.grams >= 0 && !/NaN|Infinity|undefined/.test(i.text), `${note}: ${i.name} ${i.text}`).toBe(true);
    }
  }
  const meals = new Map<string, number>();
  for (const p of d.plan) meals.set(p.date + p.meal, (meals.get(p.date + p.meal) ?? 0) + 1);
  expect(Math.max(0, ...meals.values()), note).toBeLessThanOrEqual(MAX_DISHES);
  for (const w of planWeek(d.plan, TODAY, [], { today: TODAY, safety: d.person.safety, catalogue: c }).days) for (const m of w.meals) for (const y of m.dishes) expect(y.unavailable, note).toBe(blocked.has(y.recipeId));
  for (const a of startAhead(d.plan, x.clock, d.started, d.person.safety, c)) expect(blocked.has(a.recipeId), note).toBe(false);
  for (const p of d.plan) for (const y of leftToCook(d.plan, p.date, p.meal, d.person.safety, c)) expect(blocked.has(y.recipeId), note).toBe(false);
  for (const i of d.person.kitchen.items) expect(i.quantity === undefined || i.quantity > 0, `${note}: ${JSON.stringify(i)}`).toBe(true);
  for (const r of c.recipes.slice(0, 20)) for (const u of amountsUsed(r, 3, d.person.kitchen, c.ingredients)) expect(u.left === null || (u.left.quantity > 0 && Number.isFinite(u.left.quantity)), note).toBe(true);
  // Nothing may be on two lists at once (SHP-13).
  const extras = lists.flatMap((l) => l.state.own.map((o) => o.id)); expect(new Set(extras).size, note).toBe(extras.length);
  expect(d.person.kitchen.notes.length, note).toBeLessThanOrEqual(100);
  return { dishes: d.plan.map((p) => p.id), own: lists.flatMap((l) => l.state.own.map((o) => o.id)), events: [], removed: [], used: [] };
}

const PEOPLE = 6, STEPS_EACH = 110;
it.each(Array.from({ length: PEOPLE }, (_, i) => i + 1))("person %i: random and broken requests never damage anything", async (seed) => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const d = dice(seed * 7919);
  const accountId = await createAccount(db, { username: `chaos${seed}`, firstName: "C", password: "x", role: "tester" });
  current = { db, accountId, catalogue: c, clock: { now: NOW, day: TODAY, hour: 18 } };
  for (const step of STEPS) await account.answerAction(step, step === "diet" ? { pattern: "vegetarian" } : step === "allergies" ? { answer: "none" } : undefined);
  expect((await account.finishAction()).ok).toBe(true);
  let seen = await check(current, "starting");
  const events: string[] = [], removed: unknown[] = [], used: unknown[] = [{ items: [], staples: [] }];
  for (let i = 0; i < STEPS_EACH; i++) {
    const [name, call, args] = d.pick(moves(d, { ...seen, events, removed, used }));
    const broken = d.next() < 0.4 && args.length > 0;
    if (broken) args[Math.floor(d.next() * args.length)] = d.pick(JUNK);
    const note = `step ${i}: ${name}(${JSON.stringify(args)?.slice(0, 300)})`;
    const r = await call(...args as never[]);
    if (r.ok && name === "cooked") events.push((r.value as { event: string }).event);
    if (r.ok && name === "used") used.push(r.value);
    if (r.ok && name === "removePlanned") removed.push(r.value);
    if (!broken && !r.ok && !(name === "undoRemovePlanned" && !args[0]) && !(args[0] === "none" || args[1] === "none")) expect("message" in r ? r.message : "", note).not.toBe(GENERAL);
    seen = await check(current, note);
  }
  quiet.mockRestore();
}, 60_000);

const readable = (x: Ctx) => asAccount(db, x.accountId, async (q) => { const d = await load(q, c); for (const w of [0, 1]) await shoppingList(q, x, d, addDays(weekStart(TODAY), 7 * w)); return d; });
/** Each input, and each field inside an input, swapped for each broken value in turn. */
it("no broken value in any input of any action leaves records unreadable", async () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const accountId = await createAccount(db, { username: "sweep", firstName: "S", password: "x", role: "tester" });
  current = { db, accountId, catalogue: c, clock: { now: NOW, day: TODAY, hour: 18 } };
  for (const step of STEPS) await account.answerAction(step, step === "diet" ? { pattern: "vegetarian" } : step === "allergies" ? { answer: "none" } : undefined);
  await account.finishAction();
  await food.planDishAction(TODAY, "dinner", "chole", 2); await food.saveOwnAction(TODAY, undefined, { name: "Soap" });
  const ids = await check(current, "setting up"), d = dice(5);
  const removed = await food.removePlannedAction(ids.dishes[0]!), damage: string[] = [];
  let tried = 0;
  for (const [index] of moves(d, { ...ids, events: [], removed: [(removed as { value: unknown }).value], used: [{ items: [{ ingredient: "paneer", quantity: 5, unit: "g" }], staples: ["ghee"] }] }).entries()) {
    for (const junk of JUNK) {
      const [name, call, args] = moves(d, { ...ids, events: [], removed: [(removed as { value: unknown }).value], used: [{ items: [{ ingredient: "paneer", quantity: 5, unit: "g" }], staples: ["ghee"] }] })[index]!;
      const versions = args.flatMap((a, at) => [
        args.map((v, i) => (i === at ? junk : v)),
        ...(a && typeof a === "object" && !Array.isArray(a) ? [...Object.keys(a), "extra"].map((k) => args.map((v, i) => (i === at ? { ...a, [k]: junk } : v))) : []),
      ]);
      for (const v of versions) {
        tried++;
        await call(...v as never[]);
        await readable(current).catch(async (e) => {
          damage.push(`${name}(${JSON.stringify(v)?.slice(0, 160)}): ${String(e).replace(/\s+/g, " ").slice(0, 120)}`);
          await db.tx((q) => q("delete from fickle.shopping_weeks where account_id = $1", [accountId]));
        });
      }
    }
  }
  quiet.mockRestore();
  expect(tried).toBeGreaterThan(2000);
  expect(damage).toEqual([]);
}, 90_000);
