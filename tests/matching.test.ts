import { describe, expect, it } from "vitest";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes } from "../src/catalogue.ts";
import { atHome, matchRecipe, mostUseful, oneTimeKitchen } from "../src/domain/matching.ts";
import { addToKitchen, emptyKitchen, setFoodTaste, tastesSchema, staplesToOffer, type Kitchen } from "../src/domain/person.ts";
import { kitchenResults } from "../src/domain/ranking.ts";
import { scaleAmount, scaleRecipe } from "../src/domain/servings.ts";
import { catalogue, have, mk, person, profile } from "./helpers.ts";

const kitchen = (k: Partial<Kitchen>): Kitchen => ({ ...emptyKitchen(), ...k });
const match = (r: Parameters<typeof matchRecipe>[0], k: Partial<Kitchen>, p = profile(), servings?: number) => matchRecipe(r, kitchen(k), p, ingredients, servings);
const four = mk("four", ["tomato", "paneer", "peas", "capsicum", ["salt", 1, "tsp", 6], ["cumin-powder", 1, "tsp", 2], ["mint", 1, "g", 1, "garnish"], ["corn", 1, "g", 1, "optional"]]);

describe("kitchen matching", () => {
  it.each([
    [["tomato", "paneer", "peas", "capsicum"], "make_it_now", 0],
    [["tomato", "paneer", "peas"], "almost_there", 1],
    [["tomato", "paneer"], "almost_there", 2],
    [["tomato"], "needs_shopping", 3],
    [[], null, 4],
  ] as const)("with %j the group is %s", (ids, group, missing) => {
    const m = match(four, have(...ids));
    expect(m.group).toBe(group);
    expect(m.missing).toHaveLength(missing);
  });
  it("ignores basics, optional ingredients and garnishes", () => {
    expect(match(four, {}).missing).toEqual(["tomato", "paneer", "peas", "capsicum"]);
  });
  it("counts staples only when ticked, and ignores finished items", () => {
    const r = mk("r", ["atta", "methi-leaves"]);
    expect(match(r, have("methi-leaves")).missing).toEqual(["atta"]);
    expect(match(r, { ...have("methi-leaves"), staples: ["atta"] }).group).toBe("make_it_now");
    expect(match(r, { items: [{ ingredient: "methi-leaves", finished: true }], staples: ["atta"] }).missing).toEqual(["methi-leaves"]);
  });
  it("accepts a variety for the general ingredient, but not the reverse", () => {
    expect(match(mk("r", ["rice"]), have("basmati-rice")).group).toBe("make_it_now");
    expect(match(mk("r", ["basmati-rice"]), have("rice")).group).toBeNull();
    expect(atHome(kitchen(have("besan")), ingredients).has("chickpeas")).toBe(false);
  });
  it("accepts a basic such as oil as a substitute", () => {
    const r = mk("r", [["ghee", 1, "tbsp", 14, "essential", ["neutral-oil"]], "paneer"]);
    expect(match(r, have("paneer"))).toMatchObject({ group: "make_it_now", using: [{ insteadOf: "ghee", use: "neutral-oil" }] });
    expect(match(r, have("paneer"), profile({ neverEat: [{ ingredient: "neutral-oil" }] })).missing).toEqual(["ghee"]);
    // It is not counted as something the person has, so an empty kitchen matches nothing.
    expect(match(r, have("paneer"))).toMatchObject({ have: ["paneer"], share: 1 });
    expect(match(r, {})).toMatchObject({ group: null, have: [], missing: ["paneer"], share: 0 });
    const both = mk("r", [["ghee", 1, "tbsp", 14, "essential", ["neutral-oil", "butter"]]]);
    expect(match(both, have("butter")).using).toEqual([{ insteadOf: "ghee", use: "butter" }]);
  });
  it("orders each group by fewest missing before score", () => {
    const c = catalogue([mk("two", ["paneer", "peas", "corn"]), mk("one", ["tomato", "bhindi"])]);
    const p = person({ kitchen: have("paneer", "tomato"), activity: { ratings: { two: "loved" } } });
    expect(kitchenResults(p, c).almost_there.map((x) => x.recipe.id)).toEqual(["one", "two"]);
  });
  it("checks amounts against the right kitchen item only", () => {
    const r = mk("r", [["paneer", 200, "g", 200], ["tomato", 100, "g", 100], ["tomato", 50, "g", 50, "optional"]]);
    const items = [{ ingredient: "peas", quantity: 1, unit: "g" as const }, { ingredient: "paneer", quantity: 200, unit: "g" as const }, { ingredient: "tomato", quantity: 120, unit: "g" as const }];
    expect(match(r, { items }).mayNeedMore).toEqual([]);
    expect(match(r, { items }, profile(), 4).mayNeedMore).toEqual(["paneer", "tomato"]);
  });
  it("uses a recorded substitute, unless the profile excludes it", () => {
    const r = mk("r", [["buttermilk", 1, "cup", 240, "essential", ["curd", "coconut-milk"]], "rice"]);
    expect(match(r, have("curd", "rice"))).toMatchObject({ group: "make_it_now", using: [{ insteadOf: "buttermilk", use: "curd" }] });
    expect(match(r, have("curd", "rice"), profile({ neverEat: [{ ingredient: "curd" }] })).missing).toEqual(["buttermilk"]);
  });
  it("mentions a shortage only when both amounts are known and comparable", () => {
    const r = mk("r", [["tomato", 4, "piece", 400]]);
    const t = (quantity?: number, unit?: "piece" | "g" | "kg" | "ml") => match(r, { items: [{ ingredient: "tomato", ...(quantity ? { quantity } : {}), ...(unit ? { unit } : {}) }] });
    expect(t(3, "piece").mayNeedMore).toEqual(["tomato"]);
    expect(t(3, "piece").group).toBe("make_it_now");
    expect(t(4, "piece").mayNeedMore).toEqual([]);
    expect(t(0.3, "kg").mayNeedMore).toEqual(["tomato"]);
    expect(t(100, "ml").mayNeedMore).toEqual([]);
    expect(t().mayNeedMore).toEqual([]);
    expect(match(r, { items: [{ ingredient: "tomato", quantity: 4, unit: "piece" }] }, profile(), 4).mayNeedMore).toEqual(["tomato"]);
  });
  it("orders each group by fewest missing, and leaves out blocked and hidden recipes", () => {
    const rs = [mk("two", ["tomato", "peas", "corn"]), mk("one", ["tomato", "peas"]), mk("milk", ["paneer", "tomato"]), mk("never", ["tomato", "corn"]), mk("oven", ["tomato", "corn"], { equipment: [{ needs: "oven" }] })];
    const p = person({ safety: profile({ diet: { pattern: "vegan" }, equipment: ["stove"] }), kitchen: have("tomato"), activity: { neverRecommend: ["never"] } });
    expect(kitchenResults(p, catalogue(rs)).almost_there.map((x) => x.recipe.id)).toEqual(["one", "two"]);
  });
  it("suggests the most useful ingredients to buy", () => {
    const rs = [mk("a", ["tomato", "peas"]), mk("b", ["tomato", "corn"]), mk("c", ["tomato"])];
    expect(mostUseful(rs, emptyKitchen(), profile(), catalogue(rs), 2)).toEqual(["tomato", "corn"]);
  });
  it("keeps a one-time search separate from the saved kitchen", () => {
    const saved = kitchen({ ...have("paneer"), staples: ["rice"] });
    expect(atHome(oneTimeKitchen(["peas"], saved, true), ingredients)).toEqual(new Set(["peas", "rice"]));
    expect(atHome(oneTimeKitchen(["peas"], saved, false), ingredients)).toEqual(new Set(["peas"]));
    expect(saved.items).toHaveLength(1);
  });
});

describe("keeping the kitchen list", () => {
  it("adds by any name, spots repeats and keeps unknown items as notes", () => {
    const a = addToKitchen(emptyKitchen(), "Baingan", ingredients, { quantity: 2, unit: "piece" });
    expect(a).toMatchObject({ result: "added", kitchen: { items: [{ ingredient: "brinjal", quantity: 2 }] } });
    expect(addToKitchen(a.kitchen, "eggplant", ingredients).result).toBe("already_listed");
    const n = addToKitchen(a.kitchen, "Dragon fruit", ingredients);
    expect(n).toMatchObject({ result: "kept_as_note", kitchen: { notes: ["Dragon fruit"] } });
    expect(addToKitchen(n.kitchen, "dragon fruit", ingredients).result).toBe("already_listed");
    expect(() => addToKitchen(a.kitchen, "  ", ingredients)).toThrow();
  });
  it("replaces an item that was marked as finished", () => {
    const k = kitchen({ items: [{ ingredient: "peas", finished: true }] });
    expect(addToKitchen(k, "peas", ingredients).kitchen.items).toEqual([{ ingredient: "peas" }]);
  });
  it("does not offer staples the profile blocks", () => {
    const ids = staplesToOffer(profile({ diet: { pattern: "vegan" } }), ingredients).map((i) => i.id);
    expect(ids).toContain("rice");
    for (const x of ["ghee", "milk", "curd", "egg"]) expect(ids).not.toContain(x);
  });
});

describe("serving sizes", () => {
  const s = (quantity: number | null, unit: string, from: number, to: number, ingredient = "tomato") => scaleAmount({ ingredient, quantity, unit: unit as "g" }, from, to).text;
  it.each([
    [1.5, "tsp", 4, 2, "¾ tsp"], [1.25, "tsp", 4, 6, "2 tsp"], [0.5, "tsp", 4, 1, "¼ tsp"], [0.25, "tsp", 4, 1, "a pinch"],
    [3, "tbsp", 4, 2, "1½ tbsp"], [0.5, "tbsp", 4, 1, "½ tsp"], [1, "cup", 4, 6, "1½ cups"], [1, "cup", 4, 1, "¼ cup"], [0.75, "cup", 4, 2, "¼ cup + 2 tbsp"], [1.5, "cup", 4, 3, "1 cup + 2 tbsp"], [1.25, "cup", 4, 1, "¼ cup + 1 tbsp"], [2.25, "cup", 4, 5, "2¾ cups"], [0.25, "cup", 4, 1, "1 tbsp"],
    [500, "g", 4, 3, "375 g"], [225, "g", 4, 3, "170 g"], [50, "g", 4, 3, "38 g"], [1, "g", 12, 1, "1 g"], [500, "ml", 4, 5, "625 ml"],
    [2, "piece", 4, 3, "1½"], [1, "piece", 4, 1, "½"], [5, "clove", 4, 1, "1½ cloves"], [null, "to_taste", 4, 8, "to taste"],
  ] as const)("%s %s for %i becomes %i: %s", (q, u, from, to, text) => { expect(s(q, u, from, to)).toBe(text); });
  it("keeps cups within 13% at every serving size", () => {
    for (const r of loadAllRecipes()) for (let n = 1; n <= 12; n++) for (const l of scaleRecipe(r, n).ingredients) {
      if (l.unit !== "cup" || l.amount.unit !== "cup") continue;
      const exact = (l.quantity! * n) / r.servings;
      expect(Math.abs(l.amount.quantity! / exact - 1), `${r.id} ${n} ${l.ingredient}`).toBeLessThan(0.13);
    }
  });
  it("keeps weights of exactly 50 and rounds above it", () => { expect([s(50, "g", 1, 1), s(52, "g", 1, 1), s(53, "g", 1, 1)]).toEqual(["50 g", "50 g", "55 g"]); });
  it("rounds eggs up", () => {
    expect(s(3, "piece", 4, 2, "egg")).toBe("2");
    expect(s(4, "piece", 4, 2, "egg")).toBe("2");
  });
  it("shows the original amounts at the original servings", () => {
    for (const r of loadAllRecipes()) for (const l of scaleRecipe(r, r.servings).ingredients) if (l.unit !== "g") expect([l.amount.quantity, l.amount.unit], `${r.id} ${l.ingredient}`).toEqual([l.quantity, l.unit]);
  });
  it("warns about large batches and refuses odd servings", () => {
    expect(scaleRecipe(four, 3).largeBatchNote).toBeUndefined();
    expect(scaleRecipe(four, 4).largeBatchNote).toMatch(/bigger pan/);
    for (const n of [0, 13, 1.5, NaN]) expect(() => scaleRecipe(four, n)).toThrow();
  });
});

describe("kitchen amounts, notes and tastes", () => {
  it("refuses amounts that are not above 0", () => {
    for (const quantity of [0, -5, NaN, Infinity]) expect(() => addToKitchen(emptyKitchen(), "paneer", ingredients, { quantity, unit: "g" })).toThrow(/above 0/);
  });
  it("treats nothing left as not at home, and an unknown amount as at home", () => {
    const k = (quantity?: number) => kitchen({ items: [{ ingredient: "paneer", ...(quantity === undefined ? {} : { quantity, unit: "g" as const }) }] });
    expect([k(0), k(-1), k(NaN), k(5), k()].map((x) => atHome(x, ingredients).has("paneer"))).toEqual([false, false, false, true, true]);
    expect(addToKitchen(k(0), "paneer", ingredients, { quantity: 100, unit: "g" })).toMatchObject({ result: "added", kitchen: { items: [{ ingredient: "paneer", quantity: 100 }] } });
  });
  it("keeps every note, whatever the script", () => {
    let k = emptyKitchen();
    for (const n of ["ખાખરા", "कढ़ी पाउडर", "!!!", "???"]) { const r = addToKitchen(k, n, ingredients); expect(r.result).toBe("kept_as_note"); k = r.kitchen; }
    expect(k.notes).toHaveLength(4);
    expect(addToKitchen(k, " ખાખરા ", ingredients).result).toBe("already_listed");
  });
  it("never keeps a food as both a favourite and Show less", () => {
    const t = setFoodTaste(setFoodTaste(tastesSchema.parse({ favourites: ["egg"] }), "paneer", "favourite"), "paneer", "show_less");
    expect(t).toMatchObject({ favourites: ["egg"], showLess: ["paneer"] });
    expect(setFoodTaste(t, "paneer", "none").showLess).toEqual([]);
    expect(() => tastesSchema.parse({ favourites: ["paneer"], showLess: ["paneer"] })).toThrow();
  });
});
