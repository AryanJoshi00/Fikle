import { expect, it } from "vitest";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes } from "../src/catalogue.ts";
import type { Recipe } from "../src/domain/recipe.ts";
import { fitsDiet } from "../src/domain/search.ts";
import { assess } from "../src/domain/safety.ts";
import { JAIN_SUGGESTED, type Allergen, type Trait } from "../src/domain/vocabulary.ts";
import { catalogue, profile } from "./helpers.ts";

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
  ["dessert", 6, (r) => meal(r, "dessert")],
  ["snack", 10, (r) => meal(r, "snack")],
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
it("has at least 26 Indian and 14 international recipes from at least 6 regions, mostly Indian", () => {
  const indian = recipes.filter((r) => r.cuisine === "Indian").length;
  expect(indian).toBeGreaterThanOrEqual(26);
  expect(recipes.length - indian).toBeGreaterThanOrEqual(14);
  expect(indian / recipes.length).toBeLessThanOrEqual(0.75);
  expect(new Set(recipes.flatMap((r) => r.region ?? [])).size).toBeGreaterThanOrEqual(6);
});

/** CNT-01 needs 12 recipes for each real tester. These are the strictest likely profiles, checked with the same rules the app uses. */
const count = (diet: object, allergens: string[], equipment: string[] | null = null) => {
  const p = profile({ diet, equipment, allergies: allergens.length ? { answer: "some", allergens, ingredients: [] } : { answer: "none" } });
  const ok = recipes.filter((r) => assess(r, p, ingredients).status === "eligible");
  return { all: ok.length, breakfast: ok.filter((r) => meal(r, "breakfast")).length, dinner: ok.filter((r) => meal(r, "dinner")).length };
};
const jainDiet = { pattern: "jain", confirmed: true, exclusions: JAIN_SUGGESTED.map((trait) => ({ trait })) };
it.each([
  ["Jain without milk", jainDiet, ["milk"]], ["Jain without wheat", jainDiet, ["wheat_gluten"]], ["Jain without mustard", jainDiet, ["mustard"]],
  ["Jain without milk or wheat", jainDiet, ["milk", "wheat_gluten"]], ["Jain without nuts", jainDiet, ["peanut", "tree_nut"]],
  ["vegan", { pattern: "vegan" }, []], ["vegan without wheat", { pattern: "vegan" }, ["wheat_gluten"]], ["vegan without soy or wheat", { pattern: "vegan" }, ["soy", "wheat_gluten"]],
  ["vegetarian without milk or wheat", { pattern: "vegetarian" }, ["milk", "wheat_gluten"]],
] as [string, object, string[]][])("%s: at least 12 recipes, with 3 breakfasts and 6 dinners", (_name, diet, allergens) => {
  const n = count(diet, allergens);
  expect(n.all, JSON.stringify(n)).toBeGreaterThanOrEqual(12);
  expect(n.breakfast, JSON.stringify(n)).toBeGreaterThanOrEqual(3);
  expect(n.dinner, JSON.stringify(n)).toBeGreaterThanOrEqual(6);
});
it("someone Jain, or vegan without wheat, who owns only a stove and avoids milk still has 12 recipes", () => {
  expect(count(jainDiet, ["milk"], ["stove"]).all).toBeGreaterThanOrEqual(12);
  expect(count({ pattern: "vegan" }, ["wheat_gluten"], ["stove"]).all).toBeGreaterThanOrEqual(12);
});
