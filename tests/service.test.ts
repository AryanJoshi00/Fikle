import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAllRecipes } from "../src/catalogue.ts";
import { answer, finish, nextStep, stepsFor, summarise, toDraft, type Draft } from "../src/domain/onboarding.ts";
import { copyText } from "../src/domain/shopping.ts";
import { addDays, weekStart } from "../src/domain/dates.ts";
import { ingredients } from "../data/ingredients.ts";
import { createAccount } from "../src/server/accounts.ts";
import { clockIn } from "../src/server/clock.ts";
import { asAccount, migrate, openLocal, type Db } from "../src/server/db.ts";
import * as s from "../src/server/service.ts";
import { load, loadDraft, loadShopping, markShown } from "../src/server/store.ts";
import { catalogue, DAY } from "./helpers.ts";

const c = catalogue(loadAllRecipes());
const NOW = Date.UTC(2026, 11, 24, 6), TODAY = "2026-12-24";
let db: Db, n = 0;
beforeAll(async () => { db = await openLocal(); await migrate(db); }, 40_000);
afterAll(() => db.close());

async function someone(answers: Partial<Draft> = {}): Promise<s.Ctx> {
  const accountId = await createAccount(db, { username: `person${++n}`, firstName: "P", password: "x", role: "tester" });
  const x: s.Ctx = { db, accountId, catalogue: c, clock: { now: NOW, day: TODAY, hour: 12 } };
  const all: Draft = { diet: { pattern: "non_vegetarian" }, allergies: { answer: "none" }, ...answers };
  for (const k of stepsFor(all)) await s.answerStep(x, k, all[k]);
  await s.finishOnboarding(x);
  return x;
}
const see = (x: s.Ctx) => asAccount(db, x.accountId, (q) => load(q, c));
const list = async (x: s.Ctx, week = TODAY) => asAccount(db, x.accountId, async (q) => (await s.shoppingList(q, x, await load(q, c), week)).list);
const fails = (p: Promise<unknown>, m: RegExp) => expect(p).rejects.toThrow(m);

describe("onboarding answers", () => {
  const go = (...a: [Parameters<typeof answer>[1], unknown][]) => a.reduce<Draft>((d, [k, v]) => answer(d, k, v, ingredients), {});
  it("resumes at the first unanswered step and shows the Jain step only for Jain", () => {
    expect(nextStep({})).toBe("diet");
    expect(nextStep(go(["diet", { pattern: "vegan" }]))).toBe("allergies");
    expect(nextStep(go(["diet", { pattern: "jain" }]))).toBe("jain");
    const d = go(["diet", { pattern: "jain" }], ["jain", { exclusions: [{ trait: "onion" }] }], ["diet", { pattern: "vegan" }]);
    expect(stepsFor(d)).not.toContain("jain");
    expect(answer(d, "diet", { pattern: "jain" }, ingredients).jain).toEqual({ exclusions: [{ trait: "onion" }] });
  });
  it("lets only optional questions be skipped", () => {
    for (const k of ["diet", "jain", "allergies"] as const) expect(() => go([k, undefined])).toThrow(/needs an answer/);
    const d = go(["diet", { pattern: "vegan" }], ["allergies", { answer: "none" }], ["never", undefined], ["tastes", undefined], ["cooking", undefined], ["nutrition", undefined]);
    expect(nextStep(d)).toBe("review");
    expect(finish(d, ingredients)).toMatchObject({ safety: { equipment: null, neverEat: [] }, tastes: { servings: 2, nutrition: null } });
  });
  it("refuses unfinished or unknown answers", () => {
    expect(() => finish(go(["diet", { pattern: "vegan" }]), ingredients)).toThrow(/allergies/);
    expect(() => finish(go(["diet", { pattern: "jain" }], ["allergies", { answer: "none" }]), ingredients)).toThrow(/jain/);
    expect(() => go(["allergies", { answer: "some", allergens: [], ingredients: [] }])).toThrow(/at least one/);
    expect(() => go(["never", [{ ingredient: "unicorn" }]])).toThrow(/Unknown/);
    expect(() => go(["diet", { pattern: "custom", exclude: [] }])).toThrow(/at least one/);
  });
  it("turns Never show into a never-eat food, and drops favourites the profile excludes", () => {
    const d = go(["diet", { pattern: "vegan" }], ["allergies", { answer: "none" }], ["never", []],
      ["tastes", { favourites: ["paneer", "tomato"], showLess: ["bhindi", "bitter-gourd"], neverShow: ["bitter-gourd"], cuisines: { Gujarat: "like" } }]);
    expect(finish(d, ingredients)).toMatchObject({ clashes: ["paneer"], safety: { neverEat: [{ ingredient: "bitter-gourd" }] }, tastes: { favourites: ["tomato"], showLess: ["bhindi"] } });
  });
  it("can be edited later without losing anything, and is summarised safety first", () => {
    const d = go(["diet", { pattern: "jain" }], ["jain", { exclusions: [{ trait: "onion" }, { ingredient: "bhindi" }] }], ["allergies", { answer: "some", allergens: ["peanut"], ingredients: ["coconut"] }], ["never", []],
      ["tastes", { favourites: [], showLess: [], cuisines: {} }], ["cooking", { equipment: ["stove", "tawa"], difficulty: "easy", style: null, servings: 4 }], ["nutrition", { tag: "high_protein" }]);
    const f = finish(d, ingredients);
    expect(finish(toDraft(f.safety, f.tastes), ingredients)).toEqual(f);
    const parts = summarise(d, ingredients);
    expect(parts.map((p) => p.safety)).toEqual([true, true, true, true, false, false, false]);
    expect(parts.find((p) => p.step === "allergies")!.lines).toEqual(["peanuts, fresh coconut"]);
    expect(parts.find((p) => p.step === "jain")!.lines).toEqual(["Onion, Bhindi"]);
  });
});

describe("a person's records", () => {
  it("keeps answers between visits and starts empty after finishing", async () => {
    const accountId = await createAccount(db, { username: "halfway", firstName: "H", password: "x", role: "tester" });
    const x: s.Ctx = { db, accountId, catalogue: c, clock: { now: NOW, day: TODAY, hour: 12 } };
    await s.answerStep(x, "diet", { pattern: "vegan" });
    expect(await asAccount(db, accountId, loadDraft)).toEqual({ diet: { pattern: "vegan" } });
    await expect(see(x)).rejects.toThrow(); // no profile yet, so nothing can be shown (SAF-06)
    await fails(s.finishOnboarding(x), /Not answered/);
  });
  it("can be finished twice, for when the first answer got lost on the way", async () => {
    const x = await someone({ never: [{ ingredient: "bhindi" }] });
    expect(await s.finishOnboarding(x)).toEqual([]);
    expect((await see(x)).person.safety.neverEat).toEqual([{ ingredient: "bhindi" }]);
  });
  it("saves, hides, rates and cooks, and learns from each", async () => {
    const x = await someone();
    await s.saveRecipe(x, "chole", true); await s.saveRecipe({ ...x, clock: { ...x.clock, now: NOW + 5 } }, "sambar", true);
    await s.notNow(x, "kanda-poha", "too_long"); await s.neverRecommend(x, "egg-curry", true); await s.rate(x, "sambar", "loved", "other");
    await s.cookedRecipe(x, "sambar", 2);
    expect((await see(x)).person.activity).toMatchObject({ saved: ["sambar", "chole"], notNow: { "kanda-poha": NOW }, neverRecommend: ["egg-curry"], ratings: { sambar: "loved" }, cooked: { sambar: NOW } });
    await s.undoNotNow(x, "kanda-poha"); await s.neverRecommend(x, "egg-curry", false); await s.rate(x, "sambar", null);
    const at = await s.unsaveRecipe(x, "chole");
    expect((await see(x)).person.activity).toMatchObject({ saved: ["sambar"], notNow: {}, neverRecommend: [], ratings: {} });
    await s.restoreSaved(x, "chole", at!);
    expect((await see(x)).person.activity.saved).toEqual(["sambar", "chole"]);
    await s.resetLearning(x);
    expect((await see(x)).person.activity).toMatchObject({ saved: ["sambar", "chole"], cooked: {}, ratings: {} });
  });
  it("refuses to save, rate, cook, plan or shop for a blocked recipe", async () => {
    const x = await someone({ allergies: { answer: "some", allergens: ["peanut"], ingredients: [] } });
    for (const f of [() => s.saveRecipe(x, "kanda-poha", true), () => s.rate(x, "kanda-poha", "liked"), () => s.cookedRecipe(x, "kanda-poha", 2), () => s.addMissing(x, "kanda-poha", ["poha"], 2)]) await fails(f(), /isn’t available/);
    await fails(s.planDish(x, { date: TODAY, meal: "lunch", recipeId: "kanda-poha" }), /doesn’t fit/);
    await fails(s.saveRecipe(x, "nope", true), /isn’t available/);
    expect((await see(x)).plan).toEqual([]);
  });
  it("counts when recipes were last shown", async () => {
    const x = await someone();
    await asAccount(db, x.accountId, (q) => markShown(q, ["chole", "sambar"], NOW));
    expect((await see(x)).person.activity.lastShown).toEqual({ chole: NOW, sambar: NOW });
  });
});

describe("kitchen", () => {
  it("adds, edits, finishes, removes and restores", async () => {
    const x = await someone();
    expect(await s.addIngredient(x, "Baingan", { quantity: 500, unit: "g" })).toEqual({ result: "added", ingredient: "brinjal" });
    expect((await s.addIngredient(x, "eggplant")).result).toBe("already_listed");
    expect((await s.addIngredient(x, "Dragon fruit")).result).toBe("kept_as_note");
    await s.editIngredient(x, "brinjal", { quantity: 1, unit: "kg" });
    expect((await see(x)).person.kitchen).toEqual({ items: [{ ingredient: "brinjal", quantity: 1, unit: "kg" }], staples: [], notes: ["Dragon fruit"] });
    const gone = await s.removeIngredient(x, "brinjal");
    expect((await see(x)).person.kitchen.items).toEqual([]);
    await s.restoreIngredient(x, gone);
    await s.chooseStaples(x, ["rice", "ghee", "salt", "nope"]);
    await s.finishIngredient(x, "brinjal", true); await s.usedInCooking(x, { recipe: "chole", servings: 2, amounts: [], finished: ["ghee"] }); await s.removeKitchenNote(x, "Dragon fruit");
    expect(await see(x)).toMatchObject({ staplesSeen: true, person: { kitchen: { items: [{ ingredient: "brinjal", finished: true }], staples: ["rice"], notes: [] } } });
    await s.finishIngredient(x, "brinjal", false);
    expect((await see(x)).person.kitchen.items).toEqual([{ ingredient: "brinjal" }]);
    await fails(s.editIngredient(x, "tomato"), /no longer/);
    await expect(s.restoreIngredient(x, { ingredient: "tomato", quantity: -1, unit: "g" })).rejects.toThrow();
  });
  it("does not lose changes made at the same moment", async () => {
    const x = await someone();
    await Promise.all(["tomato", "onion", "garlic", "peas", "corn"].map((i) => s.addIngredient(x, i)));
    expect((await see(x)).person.kitchen.items).toHaveLength(5);
  });
});

describe("plan and shopping", () => {
  it("plans, moves, replaces, removes and restores dishes in order", async () => {
    const x = await someone();
    const [[a], [b], [d]] = [await s.planDish(x, { date: TODAY, meal: "dinner", recipeId: "chole" }), await s.planDish(x, { date: TODAY, meal: "dinner", recipeId: "dal-tadka", servings: 5 }), await s.planDish(x, { date: "2026-12-25", meal: "lunch", recipeId: "sambar" })];
    await s.servePlanned(x, a!, 3); await s.movePlanned(x, d!, TODAY, "dinner"); await s.replacePlanned(x, d!, "lemon-rice");
    const order = async () => (await see(x)).plan.map((e) => [e.recipeId, e.servings, e.date, e.meal]);
    const want = [["chole", 3, TODAY, "dinner"], ["dal-tadka", 5, TODAY, "dinner"], ["lemon-rice", 2, TODAY, "dinner"]];
    expect(await order()).toEqual(want);
    const removal = await s.removePlanned(x, b!);
    expect(await order()).toHaveLength(2);
    await s.undoRemovePlanned(x, removal);
    expect(await order()).toEqual(want);
    await s.planDish(x, { date: TODAY, meal: "dinner", recipeId: "bhindi-sabzi" });
    await fails(s.planDish(x, { date: TODAY, meal: "dinner", recipeId: "palak-paneer" }), /already has 4/);
    await fails(s.planDish(x, { date: "2026-12-10", meal: "dinner", recipeId: "palak-paneer" }), /Past weeks/);
  });
  it("repeats last week, and Undo takes away only what was added and not cooked", async () => {
    const x = await someone({ allergies: { answer: "some", allergens: ["peanut"], ingredients: [] } }), before = { ...x, clock: { now: NOW - 7 * 86_400_000, day: addDays(TODAY, -7), hour: 12 } };
    await fails(s.repeatPlannedWeek(x, TODAY), /nothing from last week/);
    await s.planDish(before, { date: before.clock.day, meal: "dinner", recipeId: "chole", servings: 4 }); await s.planDish(before, { date: addDays(TODAY, -5), meal: "lunch", recipeId: "sambar" });
    await asAccount(db, x.accountId, (q) => q("insert into fickle.plan_entries (id, account_id, date, meal, recipe_id, servings, position) values (gen_random_uuid(), fickle.me(), $1::text::date, 'lunch', 'kanda-poha', 2, 2)", [addDays(TODAY, -6)]));
    const r = await s.repeatPlannedWeek(x, TODAY);
    expect(r).toMatchObject({ added: [expect.any(String), expect.any(String)], leftOut: 1 });
    expect((await see(x)).plan.filter((d) => d.date >= TODAY).map((d) => [d.recipeId, d.servings, d.date, d.cooked])).toEqual([["chole", 4, TODAY, false], ["sambar", 2, addDays(TODAY, 2), false]]);
    const planned = () => asAccount(db, x.accountId, (q) => q("select 1 from fickle.events where kind = 'planned'")).then((e) => e.length);
    expect(await planned()).toBe(4);
    await fails(s.repeatPlannedWeek(x, addDays(TODAY, -14)), /Past weeks/);
    const other = await someone(); await s.undoPlanned(other, r.added); expect((await see(x)).plan).toHaveLength(5); // nobody else's
    await s.cookPlanned(x, r.added[0]!, true); await s.undoPlanned(x, r.added);
    expect((await see(x)).plan.map((d) => d.recipeId)).toEqual(["chole", "sambar", "kanda-poha", "chole"]);
    expect(await planned()).toBe(3);
  });
  it("links cooking on the recipe page with today's plan, and can undo it", async () => {
    const x = await someone();
    const [id] = await s.planDish(x, { date: TODAY, meal: "dinner", recipeId: "chole" });
    const { event } = await s.cookedRecipe(x, "chole", 2);
    expect((await see(x)).plan[0]!.cooked).toBe(true);
    expect((await list(x)).main).toEqual([]);
    await s.undoCooked(x, event);
    expect(await see(x)).toMatchObject({ plan: [{ cooked: false }], person: { activity: { cooked: {} } } });
    await s.cookPlanned(x, id!, true); await s.cookPlanned(x, id!, true);
    expect((await see(x)).person.activity.cooked).toEqual({ chole: NOW });
    await s.cookPlanned(x, id!, false);
    expect((await see(x)).person.activity.cooked).toEqual({});
  });
  it("never mixes up a dish with the one that replaced it", async () => {
    const x = await someone(), [id] = await s.planDish(x, { date: TODAY, meal: "dinner", recipeId: "chole" });
    const { event } = await s.cookedRecipe(x, "chole", 2);
    await s.replacePlanned(x, id!, "sambar"); await s.cookPlanned(x, id!, true); await s.cookPlanned(x, id!, false);
    expect((await see(x)).person.activity.cooked).toEqual({ chole: NOW });
    await s.cookPlanned(x, id!, true); await s.undoCooked(x, event);
    expect(await see(x)).toMatchObject({ plan: [{ recipeId: "sambar", cooked: true }], person: { activity: { cooked: { sambar: NOW } } } });
  });
  it("stops asking for a recipe's extra ingredients once it is cooked, and undo brings back what was removed (SHP-10)", async () => {
    const x = await someone(), later = { ...x, clock: { ...x.clock, now: NOW + 1000 } }, latest = { ...x, clock: { ...x.clock, now: NOW + 2000 } };
    const names = async () => (await list(x)).main.flatMap((g) => g.items.map((i) => [i.ingredient, i.added]));
    await s.addMissing(x, "palak-paneer", ["paneer"], 2);
    expect(await names()).toEqual([["paneer", true]]);
    const { event } = await s.cookedRecipe(later, "palak-paneer", 2);
    expect(await names()).toEqual([]);
    await s.undoCooked(later, event);
    expect(await names()).toEqual([["paneer", true]]);
    await s.cookedRecipe(later, "palak-paneer", 2); await s.addMissing(latest, "palak-paneer", ["paneer"], 2); // wants to cook it again
    expect(await names()).toEqual([["paneer", true]]);
    const gone = await s.removeAdded(x, TODAY, "paneer");
    expect(await names()).toEqual([]);
    await s.restoreAdded(latest, TODAY, gone);
    expect(await names()).toEqual([["paneer", true]]);
    await s.planDish(x, { date: TODAY, meal: "dinner", recipeId: "palak-paneer" });
    expect((await names()).find(([i]) => i === "paneer")).toEqual(["paneer", false]); // needed by the plan, so it can't be taken off
  });
  it("records a dish from an earlier day on that day", async () => {
    const x = await someone();
    const [id] = await s.planDish(x, { date: "2026-12-22", meal: "dinner", recipeId: "chole" });
    await s.cookPlanned(x, id!, true);
    expect((await see(x)).person.activity.cooked["chole"]).toBe(Date.parse("2026-12-22T12:00:00Z"));
  });
  it("builds, ticks, copies and moves a shopping list", async () => {
    const x = await someone();
    await s.planDish(x, { date: TODAY, meal: "dinner", recipeId: "bhindi-sabzi", servings: 4 });
    await s.addMissing(x, "palak-paneer", ["paneer", "not-in-it"], 2);
    await s.saveOwn(x, TODAY, undefined, { name: " Foil ", amount: "1 roll" });
    const l = await list(x);
    const all = l.main.flatMap((g) => g.items.map((i) => i.ingredient));
    expect(all).toEqual(expect.arrayContaining(["bhindi", "paneer"]));
    expect(l.own).toMatchObject([{ name: "Foil", amount: "1 roll", ticked: false }]);
    await s.tickItem(x, TODAY, "bhindi", true); await s.tickOwn(x, TODAY, l.own[0]!.id, true);
    const text = copyText(await list(x));
    expect(text).toContain("Paneer"); expect(text).not.toMatch(/Bhindi|Foil/);
    await s.boughtToKitchen(x, TODAY);
    expect((await see(x)).person.kitchen.items.map((i) => i.ingredient)).toEqual(["bhindi"]);
    expect((await list(x)).covered).toContain("bhindi");
    await s.removeAdded(x, TODAY, "paneer"); await s.removeOwn(x, TODAY, l.own[0]!.id);
    expect(await asAccount(db, x.accountId, (q) => loadShopping(q, TODAY))).toMatchObject({ own: [], extras: [] });
    await fails(s.tickItem(x, TODAY, "saffron", true), /no longer on the list/);
    await fails(s.saveOwn(x, TODAY, undefined, { name: "  " }), /Type an item/);
  });
  it("brings back a removed item with its tick, and refuses anything that is not one", async () => {
    const x = await someone();
    await s.restoreOwn(x, TODAY, { id: "ignored", name: "Foil", amount: "1 roll", ticked: true });
    expect((await list(x)).own).toMatchObject([{ name: "Foil", amount: "1 roll", ticked: true }]);
    for (const bad of [{ name: "Soap", ticked: "yes" }, { name: "Soap", ticked: 1 }, { name: "Soap" }, { name: " ", ticked: true }, null]) await expect(s.restoreOwn(x, TODAY, bad)).rejects.toThrow();
    expect((await list(x)).own).toHaveLength(1);
  });
  it("keeps shopping weeks within what can be planned", () => {
    const x = { clock: { now: NOW, day: TODAY, hour: 1 } }, now = weekStart(TODAY);
    expect(["2026-12-30", "2020-01-01", "2030-01-01", "rubbish", undefined].map((w) => s.shoppingWeek(x, w))).toEqual([addDays(now, 7), now, now, now, now]);
  });
});

describe("editing the profile", () => {
  it("asks first when a safety change affects saved or planned recipes, then blocks them everywhere", async () => {
    const x = await someone();
    await s.saveRecipe(x, "kanda-poha", true); await s.planDish(x, { date: TODAY, meal: "breakfast", recipeId: "lemon-rice" }).catch(() => {});
    await s.planDish(x, { date: TODAY, meal: "lunch", recipeId: "lemon-rice" });
    const peanut = { answer: "some", allergens: ["peanut"], ingredients: [] };
    const r = await s.editProfile(x, "allergies", peanut, false);
    expect(r.saved).toBe(false);
    expect(!r.saved && r.confirm).toMatch(/1 saved recipe and \d planned dish/);
    expect((await see(x)).person.safety.allergies).toEqual({ answer: "none" });
    expect(await s.editProfile(x, "allergies", peanut, true)).toMatchObject({ saved: true });
    expect((await see(x)).person.safety.allergies).toMatchObject({ allergens: ["peanut"] });
    expect(await list(x)).toMatchObject({ main: [], covered: [] });
    expect((await see(x)).person.activity.saved).toEqual(["kanda-poha"]); // FBK-03, SAF-04
  });
  it("saves taste changes at once and keeps the settings", async () => {
    const x = await someone();
    await s.changeSettings(x, { extraMeals: ["snack"], servings: 5 });
    expect(await s.editProfile(x, "nutrition", { tag: "balanced" }, false)).toMatchObject({ saved: true });
    expect((await see(x)).person.tastes).toMatchObject({ nutrition: "balanced", extraMeals: ["snack"], servings: 5 });
    await expect(s.changeSettings(x, { servings: 99 })).rejects.toThrow();
  });
  it("needs a confirmed list before a diet becomes Jain", async () => {
    const x = await someone();
    await fails(s.editProfile(x, "diet", { pattern: "jain" }, true), /Jain exclusions first/);
    expect(await s.editDietToJain(x, [{ trait: "onion" }], false)).toMatchObject({ saved: false });
    await s.editDietToJain(x, [{ trait: "onion" }], true);
    expect((await see(x)).person.safety.diet).toEqual({ pattern: "jain", confirmed: true, exclusions: [{ trait: "onion" }] });
  });
});

it("sends feedback with a type and message", async () => {
  const x = await someone();
  await s.sendFeedback(x, { type: "idea", message: "More dal", score: 5, screen: "/home" }, "0.1.0");
  await fails(s.sendFeedback(x, { type: "idea", message: " ", screen: "/" }, "0.1.0"), /Write a message/);
});
it("works out the person's own date and hour", () => {
  const t = Date.UTC(2026, 11, 24, 20);
  expect(clockIn("Asia/Kolkata", t)).toMatchObject({ now: t, midnight: Date.UTC(2026, 11, 24, 18, 30), day: "2026-12-25", hour: 1 });
  expect(clockIn("America/New_York", t)).toMatchObject({ day: "2026-12-24", hour: 15 });
  expect(clockIn("Not/AZone", t).day).toBe("2026-12-25");
  expect(DAY).toBe(86_400_000);
});
