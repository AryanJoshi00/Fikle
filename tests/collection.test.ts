import { expect, it } from "vitest";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes } from "../src/catalogue.ts";
import type { Recipe } from "../src/domain/recipe.ts";
import { fitsDiet } from "../src/domain/search.ts";
import type { Allergen, Trait } from "../src/domain/vocabulary.ts";
import { catalogue } from "./helpers.ts";

/** PRD 12.1: what the launch collection must contain. Optional ingredients count, as they do for safety. */
const recipes = loadAllRecipes();
const c = catalogue(recipes);
const parts = (r: Recipe) => r.ingredients.map((l) => ingredients.get(l.ingredient)!);
const has = (r: Recipe, ...t: Trait[]) => parts(r).some((i) => t.some((x) => i.allTraits.has(x)));
const free = (r: Recipe, ...a: Allergen[]) => parts(r).every((i) => a.every((x) => i.allergens.get(x) === "not_listed"));
const flesh = (r: Recipe) => has(r, "meat", "poultry", "fish", "seafood");
const meal = (r: Recipe, ...m: string[]) => r.meals.some((x) => m.includes(x));
const jain = (r: Recipe) => fitsDiet(r, "jain", c);

const MINIMUM: [string, number, (r: Recipe) => boolean][] = [
  ["vegetarian, no egg", 28, (r) => fitsDiet(r, "vegetarian", c)],
  ["suggested Jain list", 12, jain],
  ["Jain breakfasts", 3, (r) => jain(r) && meal(r, "breakfast")],
  ["Jain lunch or dinner", 8, (r) => jain(r) && meal(r, "lunch", "dinner")],
  ["vegan", 12, (r) => fitsDiet(r, "vegan", c)],
  ["egg without meat or fish", 4, (r) => has(r, "egg") && !flesh(r)],
  ["meat, fish or seafood", 8, flesh],
  ["fish or seafood main", 3, (r) => ["fish", "seafood"].some((t) => ingredients.get(r.mainIngredient)!.allTraits.has(t as Trait))],
  ["breakfast", 8, (r) => meal(r, "breakfast")],
  ["lunch or dinner", 28, (r) => meal(r, "lunch", "dinner")],
  ["no wheat or gluten", 15, (r) => free(r, "wheat_gluten")],
  ["no milk", 15, (r) => free(r, "milk")],
  ["no peanuts or tree nuts", 30, (r) => free(r, "peanut", "tree_nut")],
  ["stove only", 25, (r) => r.equipment.every((e) => e.needs === "stove")],
  ["easy", 20, (r) => r.difficulty === "easy"],
];
it.each(MINIMUM)("has enough recipes: %s (at least %i)", (_name, min, test) => {
  expect(recipes.filter(test).length).toBeGreaterThanOrEqual(min);
});
it("has 26 Indian and 14 international recipes from at least 6 regions", () => {
  expect(recipes.filter((r) => r.cuisine === "Indian")).toHaveLength(26);
  expect(recipes).toHaveLength(40);
  expect(new Set(recipes.flatMap((r) => r.region ?? [])).size).toBeGreaterThanOrEqual(6);
});
