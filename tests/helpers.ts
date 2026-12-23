import { ingredients } from "../data/ingredients.ts";
import { readSafetyProfile, type SafetyProfile } from "../src/domain/profile.ts";
import type { Recipe } from "../src/domain/recipe.ts";

export const openProfile = {
  diet: { pattern: "non_vegetarian" }, allergies: { answer: "none" }, neverEat: [], equipment: null,
};
export const profile = (over: Record<string, unknown> = {}): SafetyProfile =>
  readSafetyProfile({ ...openProfile, ...over }, ingredients);
export const allergicTo = (allergens: string[], ids: string[] = []) =>
  profile({ allergies: { answer: "some", allergens, ingredients: ids } });

/** A minimal recipe containing the given ingredients. */
export const dish = (ids: string[], over: Partial<Recipe> = {}): Recipe => ({
  id: "test-dish", equipment: [], videos: [],
  ingredients: ids.map((ingredient) => ({
    ingredient, quantity: 1, unit: "g", grams: 1, role: "essential", substitutes: [],
  })),
  ...over,
}) as unknown as Recipe;

// ---- Made-up recipes for testing logic. They are never part of the real collection. ----
import { nutritionTable } from "../src/catalogue.ts";
import { emptyKitchen, newActivity, tastesSchema, type Activity, type Catalogue, type Kitchen, type Person } from "../src/domain/person.ts";
import { readRecipe } from "../src/domain/recipe.ts";
import type { IngredientList } from "../src/domain/ingredients.ts";

type Line = string | [id: string, quantity: number, unit: string, grams: number, role?: string, substitutes?: string[]];
export function mk(id: string, lines: Line[], over: Record<string, unknown> = {}, list: IngredientList = ingredients): Recipe {
  const parsed = lines.map((l) => {
    const [ingredient, quantity, unit, grams, role = "essential", subs = []] = typeof l === "string" ? [l, 100, "g", 100] as const : l;
    return { ingredient, quantity, unit, grams, role, substitutes: subs.map((s) => ({ ingredient: s, quantity, unit, grams, effect: "Fine" })) };
  });
  return readRecipe({
    id, status: "draft", name: id.replace(/-/g, " "), otherNames: [], description: "Test", cuisine: "Thai", photo: null,
    meals: ["lunch", "dinner"], dishType: "main", style: "everyday", mainIngredient: parsed[0]!.ingredient, servings: 2,
    minutes: { prep: 1, cook: 1, waiting: 0 }, difficulty: "medium", spice: "mild", equipment: [{ needs: "stove" }], utensils: [],
    ingredients: parsed, method: ["Cook."], tips: [], storage: "None", variations: [], serveWith: [], safetyNotes: [], videos: [],
    record: { author: "Test", sources: [1, 2, 3].map((n) => ({ url: `https://${n}.example.com`, usedFor: "Test" })), researchedOn: "2026-01-01", decisions: [], cookedOn: null, allergenReviewer: null, reviewedOn: null },
    ...over,
  }, list);
}
export const catalogue = (recipes: Recipe[], list: IngredientList = ingredients): Catalogue => ({ recipes, ingredients: list, nutrition: nutritionTable() });
export const person = (o: { safety?: SafetyProfile; tastes?: object; kitchen?: Partial<Kitchen>; activity?: Partial<Activity> } = {}): Person => ({
  safety: o.safety ?? profile(), tastes: tastesSchema.parse(o.tastes ?? {}),
  kitchen: { ...emptyKitchen(), ...o.kitchen }, activity: { ...newActivity(), ...o.activity },
});
export const have = (...ids: string[]): Partial<Kitchen> => ({ items: ids.map((ingredient) => ({ ingredient })) });
export const DAY = 86_400_000;
