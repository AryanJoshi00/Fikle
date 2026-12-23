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
