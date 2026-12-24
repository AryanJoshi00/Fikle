import { describe, expect, it } from "vitest";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes } from "../src/catalogue.ts";
import { buildHome } from "../src/domain/home.ts";
import { addDish } from "../src/domain/plan.ts";
import { publishingProblems } from "../src/domain/recipe.ts";
import { passesFilters, textMatches } from "../src/domain/search.ts";
import { addExtras, emptyShopping } from "../src/domain/shopping.ts";
import { catalogue, DAY, mk, person, profile } from "./helpers.ts";

/** Small behaviours that deliberate code changes showed were not covered elsewhere. */
const NOW = Date.UTC(2026, 11, 24, 6);
const clock = { now: NOW, day: "2026-12-24", hour: 13 };

describe("covered after the logic check", () => {
  it("brings dismissed recipes back oldest first", () => {
    const ids = ["a", "b", "c", "d", "e", "f"];
    const c = catalogue(ids.map((id) => mk(id, ["tomato"])));
    const notNow = { a: NOW - DAY, b: NOW - 3 * DAY, c: NOW - 2 * DAY, d: NOW - 5 * DAY, e: NOW - 4 * DAY };
    expect(buildHome(person({ activity: { notNow } }), c, clock).dayOrder.order).toEqual(["f", "d", "e", "b", "c"]);
  });
  it("puts only Explore or not-yet-cooked cuisines under Try something new", () => {
    const r = [...["t1", "t2", "t3"].map((id) => mk(id, ["tomato"])), ...["i1", "i2", "i3"].map((id) => mk(id, ["paneer"], { cuisine: "Italian" }))];
    const p = person({ tastes: { cuisines: { Italian: "explore" } }, activity: { cooked: { t1: NOW - 9 * DAY, i1: NOW - 9 * DAY } } });
    const shown = buildHome(p, catalogue(r), clock).collections.find((x) => x.id === "new")!.recipes;
    expect(shown.map((x) => x.recipe.cuisine)).toEqual(shown.map(() => "Italian"));
  });
  it("filters by equipment when a recipe needs several things", () => {
    const r = mk("r", ["tomato"], { equipment: [{ needs: "stove" }, { needs: "oven" }] });
    expect(passesFilters(r, { equipment: ["oven"] }, catalogue([r]))).toBe(true);
    expect(passesFilters(r, { equipment: ["grill"] }, catalogue([r]))).toBe(false);
  });
  it("will not publish an untested alternative method", () => {
    const r = structuredClone(loadAllRecipes().find((x) => x.id === "rajma-chawal")!);
    expect(publishingProblems(r, ingredients)).toContain("Alternative method not tested");
    for (const e of r.equipment) if (e.alternative) e.alternative.verified = true;
    expect(publishingProblems(r, ingredients)).not.toContain("Alternative method not tested");
  });
  it("replaces an added ingredient only for the same recipe", () => {
    const s = addExtras(addExtras(addExtras(emptyShopping(), "a", ["tomato", "peas"], 2), "b", ["tomato"], 2), "a", ["tomato"], 4);
    expect(s.extras.map((e) => [e.recipeId, e.ingredient, e.servings])).toEqual([["a", "peas", 2], ["b", "tomato", 2], ["a", "tomato", 4]]);
  });
  it("keeps the cooked mark of a dish that is added back", () => {
    const x = { today: clock.day, safety: profile(), catalogue: catalogue([mk("a", ["tomato"])]) };
    expect(addDish([], { id: "1", date: clock.day, meal: "lunch", recipeId: "a", servings: 2, cooked: true }, x)[0]!.cooked).toBe(true);
  });
  it("leaves out a food known only by part of its name", () => {
    const c = catalogue([mk("hot", ["green-chilli"]), mk("sauce", ["light-soy-sauce"]), mk("plain", ["tomato"])]);
    expect([...textMatches("no chilli", c)]).toEqual(["sauce", "plain"]);
    expect([...textMatches("no chilli sauce", c)]).toEqual(["sauce"]);
  });
});
