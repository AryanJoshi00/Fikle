import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes } from "../src/catalogue.ts";
import { startAhead, startedKey } from "../src/domain/ahead.ts";
import { addDays, weekStart } from "../src/domain/dates.ts";
import { readBrowse, writeBrowse } from "../src/domain/filter-url.ts";
import { answer, draftSchema, finish, summarise, toDraft } from "../src/domain/onboarding.ts";
import { staplesToOffer, tastesSchema, type Kitchen } from "../src/domain/person.ts";
import { leftToCook, type PlannedDish } from "../src/domain/plan.ts";
import { kitchenResults, rank } from "../src/domain/ranking.ts";
import { checkPairings, pairings, START_AHEAD_FROM } from "../src/domain/recipe.ts";
import { search } from "../src/domain/search.ts";
import { carryOver, emptyShopping, type ShoppingState } from "../src/domain/shopping.ts";
import { amountsUsed, takeUsed, whatWasUsed } from "../src/domain/using.ts";
import { createAccount } from "../src/server/accounts.ts";
import { asAccount, migrate, openLocal, type Db } from "../src/server/db.ts";
import * as s from "../src/server/service.ts";
import { load, loadShopping } from "../src/server/store.ts";
import { catalogue, mk, person, profile } from "./helpers.ts";

/** The extra changes made by aj in the aj-uiux branch (PRD 3.3, DEC-29). */
const all = loadAllRecipes(), c = catalogue(all), of = (id: string) => all.find((r) => r.id === id)!;
const TODAY = "2026-12-24", NOW = Date.UTC(2026, 11, 24, 6);
const kitchen = (items: Kitchen["items"], staples: string[] = []): Kitchen => ({ items, staples, notes: [] });

describe("whole spices are staples (KIT-05)", () => {
  const vegetarian = profile({ diet: { pattern: "vegetarian" } });
  it("lets a well-kept kitchen make something now", () => {
    const offered = staplesToOffer(vegetarian, ingredients).map((i) => i.id);
    expect(offered).toEqual(expect.arrayContaining(["cloves", "dried-red-chilli", "bay-leaf", "fenugreek-seeds", "dried-oregano", "black-pepper"]));
    const withAll = kitchenResults(person({ safety: vegetarian, kitchen: { staples: offered } }), c).make_it_now;
    const without = kitchenResults(person({ safety: vegetarian, kitchen: { staples: offered.filter((id) => ingredients.get(id)!.category !== "Spices") } }), c).make_it_now;
    expect(withAll.length).toBeGreaterThanOrEqual(5); expect(withAll.length).toBeGreaterThan(without.length);
  });
  it("never offers a spice the profile rules out", () => {
    const ids = staplesToOffer(profile({ allergies: { answer: "some", allergens: ["mustard"], ingredients: [] } }), ingredients).map((i) => i.id);
    expect(ids).not.toContain("sambar-powder"); expect(ids).toContain("cloves");
  });
});

describe("what was never bought carries over (SHP-13)", () => {
  const paneer = mk("palak", [["paneer", 200, "g", 200], ["spinach", 500, "g", 500]]);
  const own = (id: string, ticked = false) => ({ id, name: id, category: "Other", ticked });
  const extra = (ingredient: string, servings = 2, at = 1) => ({ recipeId: "palak", ingredient, servings, at });
  const state = (x: Partial<ShoppingState>): ShoppingState => ({ ...emptyShopping(), ...x });
  it("moves what is not ticked, and leaves what is", () => {
    const old = state({ own: [own("soap"), own("milk", true)], extras: [extra("paneer"), extra("spinach")], ticks: { spinach: 500 } });
    const r = carryOver(state({ own: [own("foil")] }), [old], [paneer]);
    expect(r.state).toEqual({ ticks: {}, own: [own("soap"), own("foil")], extras: [extra("paneer")] });
    expect(r.earlier).toEqual([{ ticks: { spinach: 500 }, own: [own("milk", true)], extras: [extra("spinach")] }]);
  });
  it("keeps this week's choice, counts a tick only for the amount it was made for, and settles after one pass", () => {
    const old = [state({ extras: [extra("paneer", 2)] }), state({ extras: [extra("paneer", 3, 2), extra("spinach", 6)], ticks: { spinach: 500 } })];
    const r = carryOver(state({ extras: [extra("paneer", 8, 9)] }), old, [paneer]);
    expect(r.state.extras).toEqual([extra("spinach", 6), extra("paneer", 8, 9)]);
    expect(carryOver(r.state, r.earlier, [paneer])).toEqual(r);
    expect(carryOver(emptyShopping(), old, [paneer]).state.extras.find((e) => e.ingredient === "paneer")!.servings).toBe(3); // the latest one
  });
});

describe("cooking uses up amounts (KIT-16)", () => {
  const r = mk("dal", [["rice", 200, "g", 200], ["onion", 1, "piece", 150], ["milk", 100, "ml", 103], ["coriander-leaves", 2, "tbsp", 8, "optional"], ["ghee", 1, "tbsp", 14]]);
  const used = (items: Kitchen["items"], servings = 2, staples: string[] = []) => amountsUsed(r, servings, kitchen(items, staples), ingredients).map((u) => [u.ingredient, u.left && `${u.left.quantity} ${u.left.unit}`, u.sure]);
  it("takes off what the recipe needs, for the servings cooked", () => {
    expect(used([{ ingredient: "rice", quantity: 1, unit: "kg" }, { ingredient: "onion", quantity: 3, unit: "piece" }, { ingredient: "milk", quantity: 1, unit: "l" }])).toEqual([["rice", "800 g", true], ["onion", "2 piece", true], ["milk", "900 ml", true]]);
    expect(used([{ ingredient: "rice", quantity: 2, unit: "kg" }], 4)).toEqual([["rice", "1.6 kg", true]]);
    expect(used([{ ingredient: "rice", quantity: 200, unit: "g" }])).toEqual([["rice", null, true]]);
    expect(used([{ ingredient: "rice", quantity: 150, unit: "g" }])).toEqual([["rice", null, true]]);
  });
  it("never guesses: unknown or different measures, staples and finished items are left alone", () => {
    expect(used([{ ingredient: "rice" }, { ingredient: "ghee", quantity: 2, unit: "piece" }, { ingredient: "onion", quantity: 2, unit: "piece", finished: true }, { ingredient: "tomato", quantity: 5, unit: "piece" }], 2, ["ghee"])).toEqual([]);
  });
  it("is not sure about optional ingredients, or which of two kinds of rice was used", () => {
    expect(used([{ ingredient: "coriander-leaves", quantity: 100, unit: "g" }])).toEqual([["coriander-leaves", "92 g", false]]);
    const general = [...ingredients.all()].find((i) => i.varietyOf === "rice")!.id;
    expect(used([{ ingredient: general, quantity: 1, unit: "kg" }])).toEqual([[general, "800 g", true]]);
  });
  it("applies only what was shown and ticked, and never twice", () => {
    const k = kitchen([{ ingredient: "rice", quantity: 1, unit: "kg" }, { ingredient: "onion", quantity: 1, unit: "piece" }], ["ghee"]);
    const seen = [{ ingredient: "rice", quantity: 1, unit: "kg" as const }, { ingredient: "onion", quantity: 1, unit: "piece" as const }];
    const once = takeUsed(k, r, 2, seen, ingredients);
    expect(once.items).toEqual([{ ingredient: "rice", quantity: 800, unit: "g" }, { ingredient: "onion", quantity: 1, unit: "piece", finished: true }]);
    expect(takeUsed(once, r, 2, seen, ingredients)).toEqual(once);
    expect(takeUsed(k, r, 2, [], ingredients)).toEqual(k);
  });
  it("says it in plain words, and offers the rest as finished or not", () => {
    const v = whatWasUsed(r, 2, kitchen([{ ingredient: "rice", quantity: 1, unit: "kg" }, { ingredient: "onion", quantity: 1, unit: "piece" }], ["ghee"]), ingredients);
    expect(v.amounts.map((a) => a.text)).toEqual(["800 g left, was 1 kg", "All used, was 1 piece"]);
    expect(v.finished.map((f) => f.id)).toEqual(["rice", "ghee"]);
  });
  it("gives a sensible answer for every real recipe and measure", () => {
    for (const x of all) for (const unit of ["g", "kg", "ml", "l", "piece", "cup", "tbsp", "tsp", "clove", "sprig"] as const) {
      for (const u of amountsUsed(x, 3, kitchen(x.ingredients.map((l) => ({ ingredient: l.ingredient, quantity: 7, unit }))), ingredients)) {
        expect(u.left === null || u.left.quantity > 0, `${x.id} ${u.ingredient} ${unit}`).toBe(true);
        if (u.left && u.left.unit === unit) expect(u.left.quantity).toBeLessThan(7);
      }
    }
  });
});

describe("start ahead (HOM-11)", () => {
  const dish = (over: Partial<PlannedDish> = {}): PlannedDish => ({ id: "a", date: addDays(TODAY, 1), meal: "lunch", recipeId: "rajma-chawal", servings: 2, cooked: false, ...over });
  const at = (hour: number, plan = [dish()], started: string[] = [], safety = profile()) => startAhead(plan, { now: NOW, day: TODAY, hour }, new Set(started), safety, c).map((a) => [a.what, a.when]);
  it("covers every recipe with a long wait", () => {
    for (const r of all) expect(r.startAhead !== undefined, r.id).toBe(r.minutes.waiting >= START_AHEAD_FROM);
    expect(() => mk("x", ["rice"], { minutes: { prep: 1, cook: 1, waiting: 200 } })).toThrow(/startAhead/);
    expect(() => mk("x", ["rice"], { startAhead: "Soak it" })).toThrow(/startAhead/);
  });
  it("says when to start", () => {
    expect(at(18)).toEqual([["Soak the rajma", "Tonight, before bed"]]);
    expect(at(9, [dish({ date: TODAY, meal: "dinner" })])).toEqual([["Soak the rajma", "Today by about 10 am"]]);
    expect(at(10, [dish({ date: TODAY, meal: "dinner" })])).toEqual([["Soak the rajma", "Start now"]]);
    expect(at(8, [dish({ date: TODAY, meal: "dinner", recipeId: "moong-dal-chilla" })])).toEqual([["Soak the moong dal", "Today by about 4 pm"]]);
    expect(at(17, [dish({ date: TODAY, meal: "dinner" })])).toEqual([["Soak the rajma", undefined]]);
    expect(at(10, [dish({ recipeId: "idli", meal: "breakfast" })])).toEqual([["Soak the rice and dal for the batter", "Today by about 3 pm"]]);
    expect(at(18, [dish({ meal: "dinner" })])).toEqual([["Soak the rajma", "Tomorrow by about 10 am"]]);
  });
  it("stays quiet when there is nothing to do", () => {
    expect(at(18, [dish({ cooked: true })])).toEqual([]);
    expect(at(18, [dish({ date: addDays(TODAY, 2) })])).toEqual([]);
    expect(at(18, [dish({ date: TODAY, meal: "breakfast" })])).toEqual([]);
    expect(at(18, [dish({ recipeId: "dal-tadka" })])).toEqual([]);
    expect(at(18, [dish()], [startedKey(dish())])).toEqual([]);
    expect(at(18, [dish(), dish({ id: "b" })])).toHaveLength(1); // one lot of soaking
    expect(at(18, [dish()], [], profile({ neverEat: [{ ingredient: "rajma" }] }))).toEqual([]);
  });
});

describe("spice (PRO-12, DIS-03)", () => {
  const spicy = catalogue(["none", "mild", "medium", "hot"].map((spice) => mk(`dish-${spice}`, ["tomato"], { spice })));
  const order = (tastes: object, tooSpicy: string[] = []) => rank(spicy.recipes, person({ tastes, activity: { tooSpicy } }), spicy);
  it("moves hotter dishes down, step by step, and never hides one", () => {
    const r = order({ spice: "mild" });
    expect(r.map((x) => x.recipe.spice)).toEqual(["mild", "none", "medium", "hot"]);
    expect(r[0]!.reason).toBe("Mild, the way you like it"); expect(r).toHaveLength(4);
    expect(new Set(order({}).map((x) => x.score)).size).toBe(1);
  });
  it("learns from “Too spicy”", () => {
    const score = Object.fromEntries(order({}, ["dish-medium"]).map((x) => [x.recipe.spice, x.score]));
    expect(score["hot"]).toBeLessThan(score["mild"]!); expect(score["mild"]).toBe(score["none"]);
  });
  it("can be filtered, and the choice lives in the address", () => {
    const b = readBrowse({ spice: "mild,none,volcanic" });
    expect(b.filters).toEqual({ spice: ["mild", "none"] }); expect(writeBrowse(b)).toBe("spice=mild%2Cnone");
    expect(new Set(search(person(), c, "", b.filters).results.map((x) => x.recipe.spice))).toEqual(new Set(["mild", "none"]));
  });
  it("is asked with the cooking questions, and older answers still open", () => {
    const old = { equipment: null, difficulty: null, style: null, servings: 2 };
    expect(draftSchema.parse({ cooking: old }).cooking!.spice).toBeNull(); expect(tastesSchema.parse({}).spice).toBeNull();
    const d = answer({ diet: { pattern: "vegan" }, allergies: { answer: "none" } }, "cooking", { ...old, spice: "hot" }, ingredients), f = finish(d, ingredients);
    expect(f.tastes.spice).toBe("hot"); expect(toDraft(f.safety, f.tastes).cooking!.spice).toBe("hot");
    expect(summarise(d, ingredients).find((p) => p.step === "cooking")!.lines).toContain("Spice: Hot");
  });
});

describe("goes well with (RCP-13)", () => {
  it("only links real recipes, and works both ways", () => {
    expect(() => checkPairings([mk("a", ["rice"], { goesWith: ["b"] })])).toThrow(/isn't another recipe/);
    expect(() => checkPairings([mk("a", ["rice"], { goesWith: ["a"] })])).toThrow(/isn't another recipe/);
    expect(() => checkPairings([mk("a", ["rice"], { goesWith: ["b", "b"] }), mk("b", ["rice"])])).toThrow(/twice/);
    const [a, b] = [mk("a", ["rice"], { goesWith: ["b"] }), mk("b", ["rice"])];
    expect(pairings(b, [a, b])).toEqual([a]); expect(pairings(a, [a, b])).toEqual([b]);
    expect(pairings(of("sambar"), all).map((r) => r.id)).toEqual(expect.arrayContaining(["idli", "lemon-rice", "neer-dosa"]));
  });
  it("pairs dishes that can share a meal", () => {
    for (const r of all) for (const p of pairings(r, all)) expect([r, p].some((x) => ["dessert", "snack"].includes(x.dishType)) || r.meals.some((m) => p.meals.includes(m)), `${r.id} with ${p.id}`).toBe(true);
  });
});

describe("saved for each person", () => {
  let db: Db, n = 0;
  beforeAll(async () => { db = await openLocal(); await migrate(db); }, 40_000);
  afterAll(() => db.close());
  const someone = async (allergens: string[] = []): Promise<s.Ctx> => {
    const accountId = await createAccount(db, { username: `extra${++n}`, firstName: "P", password: "x", role: "tester" }), x: s.Ctx = { db, accountId, catalogue: c, clock: { now: NOW, day: TODAY, hour: 12 } };
    await s.answerStep(x, "diet", { pattern: "non_vegetarian" }); await s.answerStep(x, "allergies", allergens.length ? { answer: "some", allergens, ingredients: [] } : { answer: "none" });
    await s.finishOnboarding(x); return x;
  };
  const see = (x: s.Ctx) => asAccount(db, x.accountId, (q) => load(q, c));
  const list = (x: s.Ctx, week = x.clock.day) => asAccount(db, x.accountId, async (q) => (await s.shoppingList(q, x, await load(q, c), week)).list);
  const inDays = (x: s.Ctx, days: number): s.Ctx => ({ ...x, clock: { ...x.clock, now: NOW + days * 86_400_000, day: addDays(TODAY, days) } });
  const fails = (p: Promise<unknown>, m: RegExp) => expect(p).rejects.toThrow(m);

  it("asks once about spices", async () => {
    const x = await someone(); expect((await see(x)).spicesSeen).toBe(false);
    await s.chooseStaples(x, ["cloves", "rice"]); expect(await see(x)).toMatchObject({ spicesSeen: true, staplesSeen: true, person: { kitchen: { staples: ["cloves", "rice"] } } });
  });
  it("carries a list into the next week, whatever is done first, without ever doubling it", async () => {
    const x = await someone(), next = inDays(x, 7), later = inDays(x, 21), own = async (y: s.Ctx, w?: string) => (await list(y, w)).own.map((o) => o.name);
    await s.saveOwn(x, TODAY, undefined, { name: "Soap" }); await s.saveOwn(x, TODAY, undefined, { name: "Milk" }); await s.saveOwn(x, addDays(TODAY, 7), undefined, { name: "Foil" });
    await s.addMissing(x, "palak-paneer", ["paneer"], 2);
    await s.tickOwn(x, TODAY, (await list(x)).own[1]!.id, true);
    expect(await own(x)).toEqual(["Soap", "Milk"]); expect(await own(x, addDays(TODAY, 7))).toEqual(["Foil"]); // next week's list is its own until then
    expect(await own(next)).toEqual(["Soap", "Foil"]); expect((await list(next)).main.flatMap((g) => g.items.map((i) => i.ingredient))).toEqual(["paneer"]);
    const soap = (await list(next)).own[0]!; await s.tickOwn(next, next.clock.day, soap.id, true);
    expect((await list(next)).own.map((o) => [o.name, o.ticked])).toEqual([["Soap", true], ["Foil", false]]);
    expect(await asAccount(db, x.accountId, (q) => loadShopping(q, TODAY))).toMatchObject({ own: [{ name: "Milk" }], extras: [] });
    await s.removeAdded(next, next.clock.day, "paneer"); await s.removeOwn(next, next.clock.day, soap.id);
    expect(await own(next)).toEqual(["Foil"]); expect((await list(next)).main).toEqual([]);
    expect(await own(later)).toEqual(["Foil"]); // nothing taken off comes back
  });
  it("lets this week's list be finished and moved to the kitchen", async () => {
    const x = await someone(), next = inDays(x, 7);
    await s.addMissing(x, "palak-paneer", ["paneer"], 2); await s.tickItem(next, next.clock.day, "paneer", true); await s.boughtToKitchen(next, next.clock.day);
    expect((await see(next)).person.kitchen.items.map((i) => i.ingredient)).toEqual(["paneer"]); expect((await list(inDays(x, 14))).main).toEqual([]);
  });
  it("offers what cooking used, changes it only when asked, and can undo it", async () => {
    const x = await someone(); await s.addIngredient(x, "rajma", { quantity: 1, unit: "kg" }); await s.chooseStaples(x, ["ghee"]);
    const { used, event } = await s.cookedRecipe(x, "rajma-chawal", 4), before = (await see(x)).person.kitchen;
    expect(used.amounts).toEqual([expect.objectContaining({ id: "rajma", quantity: 1, unit: "kg", sure: true })]); expect(before.items).toEqual([{ ingredient: "rajma", quantity: 1, unit: "kg" }]);
    const input = { recipe: used.recipe, servings: 4, amounts: [{ ingredient: "rajma", quantity: 1, unit: "kg" }], finished: ["ghee"] };
    const was = await s.usedInCooking(x, input), after = (await see(x)).person.kitchen;
    expect(after.items[0]!.quantity).toBeLessThan(1000); expect(after.staples).toEqual([]);
    await s.usedInCooking(x, input); expect((await see(x)).person.kitchen).toEqual(after); // sent twice
    await s.undoUsed(x, was); expect((await see(x)).person.kitchen).toEqual(before);
    await s.undoCooked(x, event);
    const [id] = await s.planDish(x, { date: TODAY, meal: "dinner", recipeId: "rajma-chawal", servings: 2 });
    expect((await s.cookPlanned(x, id!, true))!.used).toMatchObject({ servings: 2, amounts: [{ id: "rajma" }] }); expect(await s.cookPlanned(x, id!, true)).toBeUndefined();
  });
  it("plans a whole meal or nothing, and undoes exactly that", async () => {
    const x = await someone(["peanut"]), meal = { date: TODAY, meal: "dinner" as const };
    const added = await s.planDish(x, { ...meal, recipeId: "chole", also: ["matar-pulao", "sooji-halwa", "chole"], servings: 3 });
    expect((await see(x)).plan.map((d) => [d.recipeId, d.servings])).toEqual([["chole", 3], ["matar-pulao", 3], ["sooji-halwa", 3]]);
    await fails(s.planDish(x, { ...meal, recipeId: "dal-tadka", also: ["bhindi-sabzi"] }), /room for 1 more dish\./);
    await fails(s.planDish(x, { ...meal, date: addDays(TODAY, 1), recipeId: "dal-tadka", also: ["kanda-poha"] }), /doesn’t fit/);
    expect((await see(x)).plan).toHaveLength(3);
    const d = await see(x); expect(leftToCook(d.plan, TODAY, "dinner", d.person.safety, c)).toHaveLength(3);
    await s.cookPlanned(x, added[0]!, true); await s.undoPlanned(x, added); expect((await see(x)).plan.map((p) => p.recipeId)).toEqual(["chole"]);
  });
  it("remembers that soaking has started, for that dish on that day only", async () => {
    const x = await someone(), tomorrow = addDays(TODAY, 1), [id] = await s.planDish(x, { date: tomorrow, meal: "lunch", recipeId: "chole" });
    const reminders = async () => { const d = await see(x); return startAhead(d.plan, { now: NOW, day: TODAY, hour: 18 }, d.started, d.person.safety, c).map((a) => a.recipeId); };
    expect(await reminders()).toEqual(["chole"]);
    await s.startedAhead(x, id!, true); expect(await reminders()).toEqual([]);
    await s.servePlanned(x, id!, 5); await s.movePlanned(x, id!, tomorrow, "dinner"); expect(await reminders()).toEqual([]);
    const gone = await s.removePlanned(x, id!); await s.undoRemovePlanned(x, gone); expect(await reminders()).toEqual([]);
    await s.replacePlanned(x, id!, "rajma-chawal"); expect(await reminders()).toEqual(["rajma-chawal"]);
    await s.replacePlanned(x, id!, "chole"); await s.startedAhead(x, id!, false); expect(await reminders()).toEqual(["chole"]);
    await fails(s.startedAhead(x, crypto.randomUUID(), true), /no longer/);
  });
  it("keeps private notes, through Reset learning, away from everyone else", async () => {
    const x = await someone(["peanut"]), y = await someone();
    expect(await s.noteOnRecipe(x, "chole", "  Less salt\r\nKids liked it ")).toBe("");
    expect((await see(x)).recipeNotes).toEqual({ chole: "Less salt\nKids liked it" }); expect((await see(y)).recipeNotes).toEqual({});
    await s.resetLearning(x); expect((await see(x)).recipeNotes).toHaveProperty("chole");
    expect(await s.noteOnRecipe(x, "chole", " ")).toBe("Less salt\nKids liked it"); expect((await see(x)).recipeNotes).toEqual({});
    await fails(s.noteOnRecipe(x, "chole", "x".repeat(1001)), /1,000/); await fails(s.noteOnRecipe(x, "kanda-poha", "Hi"), /isn’t available/); await fails(s.noteOnRecipe(x, "nope", ""), /can’t find/);
  });
  it("counts “Too spicy” only while that is the rating", async () => {
    const x = await someone(); await s.rate(x, "chole", "okay", "too_spicy"); expect((await see(x)).person.activity.tooSpicy).toEqual(["chole"]);
    await s.rate(x, "chole", "loved"); expect((await see(x)).person.activity.tooSpicy).toEqual([]);
  });
  it("starts weeks on Monday for carrying over", () => expect(weekStart(TODAY)).toBe("2026-12-21"));
});
