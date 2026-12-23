import * as z from "zod";
import { normalise, type IngredientList } from "./ingredients.ts";
import type { NutritionTable } from "./nutrition.ts";
import type { SafetyProfile } from "./profile.ts";
import type { Recipe } from "./recipe.ts";
import { ingredientBlocks } from "./safety.ts";
import { CUISINE_KEYS, DIFFICULTIES, MEALS, NUTRITION_TAGS, STYLES, type CuisineKey } from "./vocabulary.ts";

/** Optional answers from O5 to O7. Never used for safety. */
export const tastesSchema = z.strictObject({
  favourites: z.array(z.string()).default([]),
  /** Dislikes set to "Show less". Dislikes set to "Never show" live in the safety profile. */
  showLess: z.array(z.string()).default([]),
  cuisines: z.partialRecord(z.enum(CUISINE_KEYS), z.enum(["like", "explore", "show_less", "hide"])).default({}),
  difficulty: z.enum(DIFFICULTIES).nullable().default(null),
  style: z.enum(STYLES).nullable().default(null),
  nutrition: z.enum(NUTRITION_TAGS).nullable().default(null),
  servings: z.int().min(1).max(12).default(2),
  extraMeals: z.array(z.enum(MEALS).extract(["snack", "dessert"])).default([]),
});
export type Tastes = z.infer<typeof tastesSchema>;

export interface KitchenItem {
  ingredient: string;
  quantity?: number;
  unit?: "g" | "kg" | "ml" | "l" | "tsp" | "tbsp" | "cup" | "piece" | "clove" | "sprig";
  finished?: boolean;
}
export interface Kitchen {
  items: KitchenItem[];
  /** Staples ticked in K2. */
  staples: string[];
  /** KIT-03: kept for the person, never used for matching. */
  notes: string[];
}
export const emptyKitchen = (): Kitchen => ({ items: [], staples: [], notes: [] });

export type Rating = "loved" | "liked" | "okay" | "not_liked";
/** Times are milliseconds since 1970. */
export interface Activity {
  ratings: Record<string, Rating>;
  neverRecommend: string[];
  notNow: Record<string, number>;
  cooked: Record<string, number>;
  saved: string[];
  planned: string[];
  lastShown: Record<string, number>;
}
export const newActivity = (): Activity => ({
  ratings: {}, neverRecommend: [], notNow: {}, cooked: {}, saved: [], planned: [], lastShown: {},
});

/** SET-05: keeps saved recipes and the plan. */
export const resetLearning = (a: Activity): Activity => ({ ...newActivity(), saved: a.saved, planned: a.planned });

export interface Person { safety: SafetyProfile; tastes: Tastes; kitchen: Kitchen; activity: Activity }
export interface Catalogue { recipes: readonly Recipe[]; ingredients: IngredientList; nutrition: NutritionTable }

export const cuisineKey = (r: Recipe): CuisineKey => r.region ?? r.cuisine;

/** A choice for a region beats the choice for the whole cuisine: Hide Indian, Like Gujarati shows Gujarati. */
export const cuisinePreference = (r: Recipe, t: Tastes) =>
  (r.region && t.cuisines[r.region]) ?? t.cuisines[r.cuisine];

/** PRO-09: an exclusion beats a favourite. Returns the clashes so the app can say so. */
export function settleFavourites(t: Tastes, safety: SafetyProfile, list: IngredientList) {
  const clashes = t.favourites.filter((id) => ingredientBlocks(id, safety, list).length > 0);
  return { tastes: { ...t, favourites: t.favourites.filter((id) => !clashes.includes(id)) }, clashes };
}

export type AddResult = { result: "added" | "already_listed" | "kept_as_note"; kitchen: Kitchen };
/** KIT-02 and KIT-03 */
export function addToKitchen(k: Kitchen, name: string, list: IngredientList, amount: Pick<KitchenItem, "quantity" | "unit"> = {}): AddResult {
  const found = list.findByName(name);
  if (!found) {
    const note = name.trim();
    if (!note) throw new Error("Type an ingredient name");
    return k.notes.some((n) => normalise(n) === normalise(note))
      ? { result: "already_listed", kitchen: k }
      : { result: "kept_as_note", kitchen: { ...k, notes: [...k.notes, note] } };
  }
  if (k.items.some((i) => i.ingredient === found.id && !i.finished)) return { result: "already_listed", kitchen: k };
  return {
    result: "added",
    kitchen: { ...k, items: [...k.items.filter((i) => i.ingredient !== found.id), { ingredient: found.id, ...amount }] },
  };
}

/** KIT-05: staples offered in K2, without anything the profile blocks. */
export const staplesToOffer = (safety: SafetyProfile, list: IngredientList) =>
  list.all().filter((i) => i.kind === "staple" && ingredientBlocks(i.id, safety, list).length === 0);
