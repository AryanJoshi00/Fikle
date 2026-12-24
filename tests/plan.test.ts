import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { INGREDIENT_ROWS, ingredients } from "../data/ingredients.ts";
import { loadAllRecipes } from "../src/catalogue.ts";
import { addDays, weekDays, weekStart } from "../src/domain/dates.ts";
import { IngredientList } from "../src/domain/ingredients.ts";
import { emptyKitchen, type Kitchen } from "../src/domain/person.ts";
import { addDish, markCooked, moveDish, planSuggestions, planWeek, PlanError, profileChangeImpact, removeDish, repeatWeek, replaceDish, setServings, undoRemove, type Plan, type PlanContext, type PlannedDish } from "../src/domain/plan.ts";
import { addExtras, buildShoppingList, copyText, emptyShopping, moveTickedToKitchen, shoppingText, tick, type ShoppingList, type ShoppingState } from "../src/domain/shopping.ts";
import { allergicTo, catalogue, mk, person, profile } from "./helpers.ts";

const TODAY = "2026-12-24"; // a Thursday
const recipes = [
  mk("dal", [["toor-dal", 1, "cup", 200], ["onion", 2, "piece", 200], ["neutral-oil", 1, "tbsp", 14], ["water", 500, "ml", 500]]),
  mk("sabzi", [["bhindi", 250, "g", 250], ["onion", 1, "piece", 100], ["neutral-oil", 2, "tbsp", 28]]),
  mk("salad", [["onion", 50, "g", 50], ["peanuts", 2, "tbsp", 18, "optional"], ["mint", 5, "g", 5, "garnish"]]),
  mk("kheer", [["milk", 500, "ml", 515], ["rice", 50, "g", 50]], { meals: ["dessert"] }),
  mk("dal-two", [["toor-dal", 100, "g", 100]]), mk("dal-three", [["toor-dal", 100, "g", 100]]), mk("tofu", ["firm-tofu"]),
];
const c = catalogue(recipes);
const x: PlanContext = { today: TODAY, safety: profile(), catalogue: c };
const dish = (id: string, recipeId = "dal", over: Partial<PlannedDish> = {}): PlannedDish => ({ id, recipeId, date: TODAY, meal: "dinner", servings: 2, cooked: false, ...over });
const plan = (...d: PlannedDish[]): Plan => d.reduce<Plan>((p, y) => addDish(p, y, x), []);
const problem = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof PlanError) return e.problem; throw e; } return "none"; };

describe("repeating last week (PLN-10)", () => {
  // TODAY is a Thursday. Last week ran from the 14th to the 20th.
  const ids = () => { let i = 0; return () => `new${++i}`; };
  const last: Plan = [dish("a", "dal", { date: "2026-12-14" }), dish("b", "dal", { date: "2026-12-17", cooked: true, servings: 5 }), dish("c", "sabzi", { date: "2026-12-20", meal: "lunch" }), dish("old", "tofu", { date: "2026-12-13" })];
  it("copies the same days from today on, with servings, and not yet cooked", () => {
    const r = repeatWeek(last, TODAY, ids(), x);
    expect(r.plan.slice(0, 4)).toEqual(last);
    expect(r.plan.slice(4)).toEqual([dish("new1", "dal", { servings: 5 }), dish("new2", "sabzi", { date: "2026-12-27", meal: "lunch" })]);
    expect(r).toMatchObject({ added: ["new1", "new2"], leftOut: [] });
  });
  it("copies every day into a later week", () => {
    const now = last.map((d) => ({ ...d, date: addDays(d.date, 7) }));
    expect(repeatWeek(now, "2026-12-30", ids(), x).added).toHaveLength(3);
  });
  it("does nothing the second time, and fills a meal only up to 4 dishes", () => {
    const once = repeatWeek(last, TODAY, ids(), x).plan;
    expect(repeatWeek(once, TODAY, ids(), x)).toMatchObject({ plan: once, added: [] });
    const busy = [dish("a", "dal", { date: "2026-12-17" }), dish("b", "sabzi", { date: "2026-12-17" }), ...["salad", "dal-two", "dal-three"].map((r, i) => dish(`t${i}`, r))];
    const r = repeatWeek(busy, TODAY, ids(), x);
    expect(r.added).toHaveLength(1); expect(r.plan.filter((d) => d.date === TODAY)).toHaveLength(4);
  });
  it("leaves out recipes the profile now blocks, and recipes that are gone", () => {
    const r = repeatWeek([dish("a", "tofu", { date: "2026-12-17" }), dish("b", "gone", { date: "2026-12-18" }), dish("c", "dal", { date: "2026-12-18" })], TODAY, ids(), { ...x, safety: allergicTo(["soy"]) });
    expect(r.leftOut).toEqual(["tofu", "gone"]); expect(r.plan.filter((d) => r.added.includes(d.id)).map((d) => d.recipeId)).toEqual(["dal"]);
  });
  it("refuses past weeks and weeks too far ahead", () => {
    expect(problem(() => repeatWeek(last, "2026-12-15", ids(), x))).toBe("past_week");
    expect(problem(() => repeatWeek(last, "2027-02-01", ids(), x))).toBe("too_far_ahead");
  });
});

describe("dates", () => {
  it("starts weeks on Monday", () => {
    expect([weekStart("2026-12-21"), weekStart(TODAY), weekStart("2026-12-27"), weekStart("2026-12-28")]).toEqual(["2026-12-21", "2026-12-21", "2026-12-21", "2026-12-28"]);
    expect(weekDays("2026-12-31").at(-1)).toBe("2027-01-03");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    for (const bad of ["2026-02-30", "24-12-2026", ""]) expect(() => addDays(bad, 0)).toThrow();
  });
});

describe("weekly plan", () => {
  it("holds up to 4 dishes in a meal", () => {
    const full = plan(dish("1"), dish("2", "sabzi"), dish("3", "salad"), dish("4", "tofu"));
    expect(problem(() => addDish(full, dish("5"), x))).toBe("meal_full");
    expect(addDish(full, dish("5", "dal", { meal: "lunch" }), x)).toHaveLength(5);
    const other = addDish(full, dish("5", "dal", { meal: "lunch" }), x);
    expect(problem(() => moveDish(other, "5", TODAY, "dinner", TODAY))).toBe("meal_full");
    expect(moveDish(full, "1", TODAY, "dinner", TODAY)).toEqual(full);
  });
  it("changes one dish without touching the others", () => {
    const p = plan(dish("1"), dish("2", "sabzi"), dish("3", "salad"));
    const others = (q: Plan) => q.filter((d) => d.id !== "2");
    for (const q of [moveDish(p, "2", "2026-12-26", "lunch", TODAY), replaceDish(p, "2", "tofu", x), setServings(p, "2", 6, TODAY), markCooked(p, "2"), removeDish(p, "2", TODAY).plan]) {
      expect(others(q)).toEqual(others(p));
      expect(q).not.toEqual(p);
    }
    expect(p).toHaveLength(3);
  });
  it("can undo a removal", () => {
    const p = plan(dish("1"), dish("2", "sabzi", { servings: 5 }));
    const r = removeDish(p, "2", TODAY);
    expect(undoRemove(r.plan, r, TODAY)).toEqual(p);
    const first = removeDish(p, "1", TODAY);
    expect(undoRemove(first.plan, first, TODAY)).toEqual(p);
    expect(problem(() => undoRemove(p, first, TODAY))).toBe("duplicate_id");
    const full = plan(dish("a"), dish("b"), dish("c"), dish("d")), gone = removeDish(full, "a", TODAY);
    expect(problem(() => undoRemove(addDish(gone.plan, dish("e"), x), gone, TODAY))).toBe("meal_full");
    expect(undoRemove([], removeDish(plan(dish("1", "dal"), dish("2", "sabzi")), "2", TODAY), TODAY)).toHaveLength(1);
  });
  it("can undo removing a dish that is no longer available", () => {
    const p = plan(dish("1", "kheer", { meal: "dessert" }), dish("2"));
    const vegan = { ...x, safety: profile({ diet: { pattern: "vegan" } }) };
    const r = removeDish(p, "1", TODAY);
    const back = undoRemove(r.plan, r, TODAY);
    expect(back).toEqual(p);
    const thursday = planWeek(back, TODAY, [], vegan).days.find((d) => d.isToday)!;
    expect(thursday.meals.find((m) => m.meal === "dessert")!.dishes[0]!.unavailable).toBe(true);
  });
  it("protects past weeks, except for marking cooked", () => {
    const old: Plan = [dish("1", "dal", { date: "2026-12-20" })];
    for (const f of [() => removeDish(old, "1", TODAY), () => setServings(old, "1", 3, TODAY), () => replaceDish(old, "1", "tofu", x), () => moveDish(old, "1", TODAY, "lunch", TODAY), () => addDish([], dish("2", "dal", { date: "2026-12-20" }), x)]) expect(problem(f)).toBe("past_week");
    expect(markCooked(old, "1")[0]!.cooked).toBe(true);
    expect(problem(() => addDish([], dish("2", "dal", { date: "2026-12-21" }), x))).toBe("none");
  });
  it("plans up to 4 weeks ahead", () => {
    expect(problem(() => addDish([], dish("1", "dal", { date: "2027-01-24" }), x))).toBe("none");
    expect(problem(() => addDish([], dish("1", "dal", { date: "2027-01-25" }), x))).toBe("too_far_ahead");
  });
  it("refuses blocked, unknown and repeated entries and odd servings", () => {
    const vegan = { ...x, safety: profile({ diet: { pattern: "vegan" } }) };
    expect(problem(() => addDish([], dish("1", "kheer"), vegan))).toBe("blocked");
    expect(problem(() => replaceDish(plan(dish("1")), "1", "kheer", vegan))).toBe("blocked");
    expect(problem(() => addDish([], dish("1", "nope"), x))).toBe("unknown_recipe");
    expect(problem(() => addDish(plan(dish("1")), dish("1"), x))).toBe("duplicate_id");
    expect(problem(() => removeDish([], "9", TODAY))).toBe("not_found");
    for (const n of [0, 13, 2.5]) expect(() => setServings(plan(dish("1")), "1", n, TODAY)).toThrow();
  });
  it("lays out the week", () => {
    const p = plan(dish("1"), dish("2", "kheer", { meal: "dessert", date: "2026-12-25" }));
    const w = planWeek(p, TODAY, ["snack"], { ...x, safety: allergicTo(["milk"]) });
    expect(w).toMatchObject({ start: "2026-12-21", editable: true, hasPrevious: true, hasNext: true });
    expect(w.days).toHaveLength(7);
    expect(w.days[3]).toMatchObject({ isToday: true });
    expect(w.days[3]!.meals.map((m) => m.meal)).toEqual(["breakfast", "lunch", "dinner", "snack"]);
    expect(w.days[4]!.meals.at(-1)).toMatchObject({ meal: "dessert", dishes: [{ unavailable: true }] });
    expect(planWeek(p, "2026-11-26", [], x)).toMatchObject({ editable: false, hasPrevious: false });
    expect(planWeek(p, "2027-01-21", [], x)).toMatchObject({ editable: true, hasNext: false });
  });
  it("suggests dishes for the meal and avoids a third dinner with the same main ingredient", () => {
    const p = plan(dish("1", "dal", { date: "2026-12-21" }), dish("2", "dal-two", { date: "2026-12-22" }));
    const rated = person({ activity: { ratings: { "dal-three": "liked" } } });
    const ids = (q: Plan) => planSuggestions(q, TODAY, "dinner", rated, c).map((r) => r.recipe.id);
    expect(ids([])[0]).toBe("dal-three");
    expect(ids(p).at(-1)).toMatch(/^dal/);
    expect(ids(p)[0]).not.toBe("dal-three");
    expect(ids(plan(dish("1", "dal", { date: "2026-12-21" })))[0]).toBe("dal-three");
    expect(ids([])).not.toContain("kheer");
    expect(ids(plan(dish("9", "tofu")))).not.toContain("tofu");
    expect(ids(plan(dish("9", "tofu", { meal: "lunch" })))).not.toContain("tofu");
    expect(ids(plan(dish("9", "tofu", { date: "2026-12-23" })))).toContain("tofu");
  });
  it("counts what a profile change affects", () => {
    const p: Plan = [dish("1", "kheer"), dish("2", "kheer", { date: "2026-12-22" }), dish("3", "kheer", { cooked: true }), dish("4")];
    const r = profileChangeImpact(profile(), allergicTo(["milk"]), ["kheer", "dal"], p, TODAY, c);
    expect(r).toEqual({ savedRecipes: ["kheer"], plannedDishes: ["1"], message: "This affects 1 saved recipe and 1 planned dish." });
    expect(profileChangeImpact(allergicTo(["milk"]), allergicTo(["milk", "egg"]), ["kheer"], p, TODAY, c).message).toBeUndefined();
  });
});

const list = (p: Plan, k: Partial<Kitchen> = {}, state: ShoppingState = emptyShopping(), safety = profile(), cat = c, week = TODAY): ShoppingList =>
  buildShoppingList({ week, today: TODAY, plan: p, kitchen: { ...emptyKitchen(), ...k }, safety, state }, cat);
const item = (l: ShoppingList, id: string) => l.main.flatMap((g) => g.items).find((i) => i.ingredient === id);
const names = (l: ShoppingList) => l.main.flatMap((g) => g.items.map((i) => i.ingredient));

describe("shopping list", () => {
  it("scales and combines the same ingredient across dishes", () => {
    const l = list(plan(dish("1", "dal", { servings: 4 }), dish("2", "sabzi")));
    expect(item(l, "onion")).toMatchObject({ text: "5", grams: 500, recipes: ["dal", "sabzi"], category: "Vegetables" });
    expect(item(l, "toor-dal")!.text).toBe("400 g");
    expect(l.makeSureYouHave.map((i) => i.ingredient)).toEqual(["neutral-oil"]);
    expect(JSON.stringify(l)).not.toContain('"water"');
  });
  it("uses grams when recipes measure differently, and ml for liquids", () => {
    expect(item(list(plan(dish("1"), dish("2", "salad"))), "onion")!.text).toBe("250 g");
    expect(item(list(plan(dish("1", "kheer", { meal: "dessert" }))), "milk")!.text).toBe("500 ml");
  });
  it("covers only this week's uncooked dishes from today on", () => {
    const p: Plan = [dish("1", "dal", { date: "2026-12-23" }), dish("2", "sabzi", { cooked: true }), dish("3", "tofu", { date: "2026-12-28" }), dish("4", "salad", { date: "2026-12-27" })];
    expect(names(list(p))).toEqual(["onion", "mint", "peanuts"]);
    expect(names(list(p, {}, emptyShopping(), profile(), c, "2026-12-28"))).toEqual(["firm-tofu"]);
  });
  it("leaves out dishes the profile now blocks", () => {
    expect(names(list([dish("1", "kheer"), dish("2", "tofu")], {}, emptyShopping(), allergicTo(["milk"])))).toEqual(["firm-tofu"]);
  });
  it("labels optional ingredients unless another dish needs them", () => {
    expect(item(list(plan(dish("1", "salad"))), "peanuts")!.optional).toBe(true);
    const both = catalogue([...recipes, mk("chaat", ["peanuts"])]);
    expect(item(list([dish("1", "salad"), dish("2", "chaat")], {}, emptyShopping(), profile(), both), "peanuts")!.optional).toBe(false);
  });
  it("subtracts comparable kitchen amounts", () => {
    const p = plan(dish("1"));
    expect(item(list(p, { items: [{ ingredient: "toor-dal", quantity: 0.05, unit: "kg" }] }), "toor-dal")!.text).toBe("150 g");
    expect(item(list(p, { items: [{ ingredient: "onion", quantity: 1, unit: "piece" }] }), "onion")!.text).toBe("1");
    const enough = list(p, { items: [{ ingredient: "onion", quantity: 5, unit: "piece" }] });
    expect(enough.covered).toEqual(["onion"]);
    expect(item(enough, "onion")).toBeUndefined();
    expect(item(list(p, { items: [{ ingredient: "onion", quantity: 5, unit: "piece", finished: true }] }), "onion")!.text).toBe("2");
  });
  it("asks the person to check when amounts are unknown or cannot be compared", () => {
    const p = plan(dish("1"), dish("2", "salad"));
    for (const k of [{ items: [{ ingredient: "onion" }] }, { staples: ["onion"] }, { items: [{ ingredient: "onion", quantity: 3, unit: "piece" as const }] }]) {
      const l = list(p, k);
      expect(l.pleaseCheck.map((i) => [i.ingredient, i.text])).toEqual([["onion", "250 g"]]);
      expect(item(l, "onion")).toBeUndefined();
    }
    expect(list(plan(dish("1", "kheer")), { staples: ["basmati-rice"] }).pleaseCheck.map((i) => i.ingredient)).toEqual(["rice"]);
  });
  it("converts volume to weight only with a verified figure", () => {
    const k = { items: [{ ingredient: "bhindi", quantity: 100, unit: "ml" as const }] };
    expect(list(plan(dish("1", "sabzi")), k).pleaseCheck).toHaveLength(1);
    const known = new IngredientList(INGREDIENT_ROWS.map((r) => (r.id === "bhindi" ? { ...r, gramsPerMl: 0.5 } : r)));
    expect(item(list([dish("1", "sabzi")], k, emptyShopping(), profile(), catalogue(recipes, known)), "bhindi")!.text).toBe("200 g");
  });
  it("keeps ticks, but unticks when more is needed", () => {
    const small = plan(dish("1"));
    const st = tick(emptyShopping(), list(small), "onion", true);
    expect(item(list(small, {}, st), "onion")).toMatchObject({ ticked: true, amountChanged: false });
    expect(item(list(plan(dish("1"), dish("2", "sabzi")), {}, st), "onion")).toMatchObject({ ticked: false, amountChanged: true });
    expect(item(list(setServings(small, "1", 1, TODAY), {}, st), "onion")).toMatchObject({ ticked: true, amountChanged: false });
    expect(item(list(small, {}, tick(st, list(small), "onion", false)), "onion")!.ticked).toBe(false);
    expect(() => tick(st, list(small), "peas", true)).toThrow();
  });
  it("adds ingredients from unplanned recipes without counting planned ones twice", () => {
    let st = addExtras(emptyShopping(), "sabzi", ["bhindi"], 2);
    st = addExtras(st, "sabzi", ["bhindi"], 4);
    expect(item(list([], {}, st), "bhindi")).toMatchObject({ text: "500 g", recipes: ["sabzi"] });
    expect(item(list(plan(dish("1", "sabzi")), {}, st), "bhindi")!.text).toBe("250 g");
    expect(names(list([], {}, st, profile(), c, "2026-12-28"))).toEqual([]);
  });
  it("rounds amounts up", () => {
    expect([[251, "weight"], [12.2, "weight"], [1230, "weight"], [2000, "weight"], [2.5, "piece"], [1, "clove"], [3.2, "clove"], [301, "volume"]].map(([value, kind]) => shoppingText({ value, kind } as never)))
      .toEqual(["255 g", "13 g", "1.25 kg", "2 kg", "3", "1 clove", "4 cloves", "305 ml"]);
  });
  it("copies as plain text, leaving out ticked items", () => {
    const p = plan(dish("1", "salad"), dish("2", "sabzi"));
    let st: ShoppingState = { ...emptyShopping(), own: [{ id: "a", name: "Dish soap", amount: "1", category: "Other", ticked: false }, { id: "b", name: "Foil", category: "Other", ticked: true }] };
    st = tick(st, list(p, {}, st), "bhindi", true);
    expect(copyText(list(p, { staples: ["onion"] }, st))).toBe("Fresh herbs\n- Mint: 5 g (optional)\n\nNuts and seeds\n- Peanuts: 18 g (optional)\n\nOther\n- Dish soap: 1\n\nPlease check at home\n- Onion: 150 g");
  });
  it("moves ticked items to the kitchen so they are not asked for again", () => {
    const p = plan(dish("1", "dal", { servings: 3 }), dish("2", "sabzi", { servings: 3 }));
    const k: Kitchen = { ...emptyKitchen(), items: [{ ingredient: "bhindi", quantity: 100, unit: "g" }, { ingredient: "toor-dal" }] };
    let st = emptyShopping();
    for (const id of ["onion", "bhindi", "toor-dal"]) st = tick(st, list(p, k, st), id, true);
    const r = moveTickedToKitchen(st, list(p, k, st), k);
    expect(r.kitchen.items).toEqual(expect.arrayContaining([{ ingredient: "bhindi", quantity: 375, unit: "g" }, { ingredient: "onion", quantity: 5, unit: "piece" }, { ingredient: "toor-dal" }]));
    const after = list(p, r.kitchen, r.state);
    expect(after.covered).toEqual(["bhindi", "onion"]);
    expect(after.pleaseCheck).toMatchObject([{ ingredient: "toor-dal", ticked: true }]);
    expect(k.items).toHaveLength(2);
  });
});

describe("random weeks", () => {
  it("buys exactly what is short, and buying it leaves nothing to buy", { timeout: 15_000 }, async () => {
    const real = loadAllRecipes();
    const cat = catalogue(real);
    const ids = [...new Set(real.flatMap((r) => r.ingredients.map((l) => l.ingredient)))].filter((i) => ingredients.get(i)!.kind !== "basic");
    await fc.assert(fc.property(
      fc.array(fc.record({ r: fc.constantFrom(...real), servings: fc.integer({ min: 1, max: 12 }), day: fc.integer({ min: 0, max: 3 }) }), { minLength: 1, maxLength: 8 }),
      fc.uniqueArray(fc.record({ ingredient: fc.constantFrom(...ids), quantity: fc.integer({ min: 1, max: 900 }) }), { selector: (i) => i.ingredient, maxLength: 8 }),
      (dishes, stock) => {
        const p: Plan = dishes.map((d, i) => dish(String(i), d.r.id, { servings: d.servings, date: addDays(TODAY, d.day) }));
        const k: Kitchen = { ...emptyKitchen(), items: stock.map((s) => ({ ...s, unit: "g" as const })) };
        let st = emptyShopping();
        const l = list(p, k, st, profile(), cat);
        for (const id of ids) {
          let need = 0;
          for (const d of dishes) for (const ln of d.r.ingredients) if (ln.ingredient === id) need += (ln.grams * d.servings) / d.r.servings;
          const short = Math.max(0, need - (stock.find((s) => s.ingredient === id)?.quantity ?? 0));
          // Another variety at home (jasmine rice for rice) means "Please check", with the full amount.
          const ask = !stock.some((s) => s.ingredient === id) && stock.some((s) => ingredients.get(s.ingredient)!.varietyOf === id);
          // SHP-12: every dish that needs it has a recorded substitute at home.
          const lines = dishes.flatMap((d) => d.r.ingredients.filter((ln) => ln.ingredient === id));
          const has = (z: string) => ingredients.get(z)!.kind === "basic" || stock.some((s) => s.ingredient === z || ingredients.get(s.ingredient)!.varietyOf === z);
          const swap = !stock.some((s) => s.ingredient === id) && lines.length > 0 && lines.every((ln) => ln.substitutes.some((z) => has(z.ingredient)));
          const found = ask || swap ? l.pleaseCheck.find((i) => i.ingredient === id) : item(l, id);
          expect(found?.grams ?? 0).toBeCloseTo(short, 3);
        }
        for (const i of [...l.main.flatMap((g) => g.items), ...l.pleaseCheck]) st = tick(st, l, i.ingredient, true);
        const moved = moveTickedToKitchen(st, list(p, k, st, profile(), cat), k);
        const left = list(p, moved.kitchen, moved.state, profile(), cat);
        expect([...left.main.flatMap((g) => g.items), ...left.pleaseCheck].filter((i) => !i.ticked).map((i) => i.ingredient)).toEqual([]);
      },
    ), { numRuns: 300 });
  });
});

describe("dinner variety", () => {
  const cat = catalogue(["p1", "p2", "p3"].map((id) => mk(id, ["paneer"])));
  const score = (...on: [string, string, "lunch" | "dinner"][]) => planSuggestions(on.map(([r, date, meal], i) => dish(String(i), r, { date, meal })), "2026-12-26", "dinner", person(), cat).find((s) => s.recipe.id === "p3")!.score;
  it("counts evenings, not dishes", () => {
    expect(score(["p1", "2026-12-24", "dinner"], ["p2", "2026-12-24", "dinner"])).toBe(0);
    expect(score(["p1", "2026-12-24", "dinner"], ["p1", "2026-12-25", "dinner"])).toBe(-15);
    expect(score(["p1", "2026-12-24", "lunch"], ["p1", "2026-12-25", "lunch"])).toBe(0);
    expect(score(["p1", "2026-12-17", "dinner"], ["p1", "2026-12-18", "dinner"])).toBe(0);
  });
});

describe("substitutes at home (SHP-12)", () => {
  const cat = catalogue([
    mk("kadhi", [["buttermilk", 1, "cup", 240, "essential", ["curd"]], ["ginger", 5, "g", 5]]), mk("chaas", [["buttermilk", 1, "cup", 240]]),
    mk("dal-ghee", [["ghee", 1, "tbsp", 14, "essential", ["neutral-oil"]]]),
  ]);
  const build = (ids: string[], kitchen: Partial<Kitchen>, safety = profile()) => buildShoppingList({ week: TODAY, today: TODAY, plan: ids.map((r, i) => dish(String(i), r)), kitchen: { ...emptyKitchen(), ...kitchen }, safety, state: emptyShopping() }, cat);
  const bought = (l: ShoppingList) => l.main.flatMap((g) => g.items.map((i) => i.ingredient));
  const curd = { items: [{ ingredient: "curd" }] };
  it("asks instead of telling someone to buy the original", () => {
    const l = build(["kadhi"], curd);
    expect(bought(l)).toEqual(["ginger"]);
    expect(l.pleaseCheck).toMatchObject([{ ingredient: "buttermilk", note: "You have curd, which also works", text: "240 ml" }]);
    expect(copyText(l)).toContain("- Buttermilk: 240 ml (you have curd, which also works)");
    expect(build(["dal-ghee"], {}).pleaseCheck[0]!.note).toBe("You have neutral cooking oil, which also works");
  });
  it("still buys it when one dish has no substitute, or the profile excludes the substitute", () => {
    expect(bought(build(["kadhi", "chaas"], curd))).toContain("buttermilk");
    expect(bought(build(["dal-ghee"], {}, profile({ neverEat: [{ ingredient: "neutral-oil" }] })))).toEqual(["ghee"]);
    expect(bought(build(["kadhi"], { items: [{ ingredient: "curd", finished: true }] }))).toContain("buttermilk");
  });
  it("buys again when the kitchen has nothing left", () => {
    expect(bought(build(["chaas"], { items: [{ ingredient: "buttermilk", quantity: 0, unit: "ml" }] }))).toEqual(["buttermilk"]);
  });
});
