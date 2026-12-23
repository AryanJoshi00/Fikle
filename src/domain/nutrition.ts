import type { Recipe } from "./recipe.ts";
import type { NutritionTag } from "./vocabulary.ts";

export const NUTRIENTS = ["calories", "protein", "carbohydrate", "fat", "fibre"] as const;
export type Nutrient = (typeof NUTRIENTS)[number];

export type NutritionTable = Record<string, {
  fdcId: number; usdaName: string; approximate?: string; per100g: Record<Nutrient, number | null>;
}>;

export interface NutritionEstimate {
  /** Calories in kcal, everything else in grams. */
  perServing: Record<Nutrient, number>;
  /** Ingredients with no data. They are named, never guessed. */
  notCounted: string[];
  approximations: string[];
  /** False when missing ingredients could noticeably change the numbers. */
  reliable: boolean;
}

/** Counts essential ingredients only. Optional ingredients and garnishes are left out. */
export function estimateNutrition(recipe: Recipe, table: NutritionTable): NutritionEstimate {
  const total: Record<Nutrient, number> = { calories: 0, protein: 0, carbohydrate: 0, fat: 0, fibre: 0 };
  const notCounted = new Set<string>();
  const approximations = new Set<string>();
  let weight = 0;
  let missingWeight = 0;
  for (const l of recipe.ingredients) {
    if (l.role !== "essential") continue;
    const food = Object.hasOwn(table, l.ingredient) ? table[l.ingredient] : undefined;
    if (l.ingredient !== "water") weight += l.grams;
    if (!food || NUTRIENTS.some((n) => food.per100g[n] === null)) {
      notCounted.add(l.ingredient);
      missingWeight += l.grams;
      if (!food) continue;
    }
    if (food.approximate) approximations.add(food.approximate);
    for (const n of NUTRIENTS) total[n] += ((food.per100g[n] ?? 0) * l.grams) / 100;
  }
  const perServing = { ...total };
  for (const n of NUTRIENTS) {
    const v = total[n] / recipe.servings;
    perServing[n] = n === "calories" ? Math.round(v / 5) * 5 : Math.round(v);
  }
  return {
    perServing, notCounted: [...notCounted], approximations: [...approximations],
    reliable: missingWeight <= weight * 0.02,
  };
}

/** PRD 12.3. Incomplete estimates earn no tags. */
export function nutritionTags(e: NutritionEstimate): NutritionTag[] {
  if (!e.reliable) return [];
  const { calories, protein, carbohydrate, fibre } = e.perServing;
  const tags: NutritionTag[] = [];
  if (protein >= 20) tags.push("high_protein");
  if (fibre >= 8) tags.push("high_fibre");
  if (calories <= 400) tags.push("lower_calorie");
  if (carbohydrate <= 30) tags.push("lower_carbohydrate");
  if (protein >= 15 && fibre >= 6 && calories <= 600) tags.push("balanced");
  return tags;
}
