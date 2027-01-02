import * as z from "zod";
import { normalise, type IngredientList } from "./ingredients.ts";
import type { NutritionTable } from "./nutrition.ts";
import type { SafetyProfile } from "./profile.ts";
import type { Recipe } from "./recipe.ts";
import { ingredientBlocks } from "./safety.ts";
import { CUISINE_KEYS, DIFFICULTIES, MEALS, NUTRITION_TAGS, SPICES, STYLES, type CuisineKey } from "./vocabulary.ts";

/** Optional answers from O5 to O7. Never used for safety. */
export const tastesSchema = z.strictObject({
  favourites: z.array(z.string()).default([]),
  /** Dislikes set to "Show less". Dislikes set to "Never show" live in the safety profile. */
  showLess: z.array(z.string()).default([]),
  cuisines: z.partialRecord(z.enum(CUISINE_KEYS), z.enum(["like", "explore", "show_less", "hide"])).default({}),
  difficulty: z.enum(DIFFICULTIES).nullable().default(null),
  style: z.enum(STYLES).nullable().default(null),
  /** How spicy they like food (PRO-12). It moves recipes up or down and never hides one. */
  spice: z.enum(SPICES).nullable().default(null),
  nutrition: z.enum(NUTRITION_TAGS).nullable().default(null),
  servings: z.int().min(1).max(12).default(2),
  extraMeals: z.array(z.enum(MEALS).extract(["snack", "dessert"])).default([]),
}).refine((t) => !t.favourites.some((id) => t.showLess.includes(id)), "The same food can’t be both a favourite and \"Show less\"");
export type Tastes = z.infer<typeof tastesSchema>;

/** O5: the latest choice for a food replaces the earlier one, so it is never in both lists. */
export function setFoodTaste(t: Tastes, id: string, choice: "favourite" | "show_less" | "none"): Tastes {
  const without = (xs: string[]) => xs.filter((x) => x !== id);
  return {
    ...t,
    favourites: [...without(t.favourites), ...(choice === "favourite" ? [id] : [])],
    showLess: [...without(t.showLess), ...(choice === "show_less" ? [id] : [])],
  };
}

export interface KitchenItem {
  ingredient: string;
  quantity?: number;
  unit?: "g" | "kg" | "ml" | "l" | "tsp" | "tbsp" | "cup" | "piece" | "clove" | "sprig";
  finished?: boolean;
  /** The use-by date this person typed in, e.g. "2027-01-04" (KIT-17). Never guessed. */
  useBy?: string;
}
/** Finished items, and items with nothing left, are not at home. An unknown amount still counts. */
export const isAtHome = (i: KitchenItem): boolean => !i.finished && (i.quantity === undefined || i.quantity > 0);

export interface Kitchen {
  items: KitchenItem[];
  /** Staples ticked in K2. */
  staples: string[];
  /** KIT-03: kept for the person, never used for matching. */
  notes: string[];
}
export const emptyKitchen = (): Kitchen => ({ items: [], staples: [], notes: [] });

/** FBK-06. "passed" is a swipe with no reason given. The ones after "other" are older answers that are still understood. */
export const NOT_NOW_REASONS = ["passed", "not_in_the_mood", "too_difficult", "already_made", "other", "too_long", "missing_ingredients"] as const;
export type NotNowReason = (typeof NOT_NOW_REASONS)[number];
export type Rating = "loved" | "liked" | "okay" | "not_liked";
/** Times are milliseconds since 1970. */
export interface Activity {
  ratings: Record<string, Rating>;
  /** Recipes rated with the reason "Too spicy". */
  tooSpicy: string[];
  neverRecommend: string[];
  notNow: Record<string, number>;
  /** Why it was passed over (FBK-06). It decides how long the recipe rests. */
  notNowReason?: Record<string, NotNowReason>;
  cooked: Record<string, number>;
  saved: string[];
  planned: string[];
  lastShown: Record<string, number>;
}
export const newActivity = (): Activity => ({
  ratings: {}, tooSpicy: [], neverRecommend: [], notNow: {}, cooked: {}, saved: [], planned: [], lastShown: {},
});

/** SET-05: keeps saved recipes and the plan. */
export const resetLearning = (a: Activity): Activity => ({ ...newActivity(), saved: a.saved, planned: a.planned });

export interface Person {
  safety: SafetyProfile; tastes: Tastes; kitchen: Kitchen; activity: Activity;
  /** What is true today (REC-10). Worked out from the clock by `withToday`, never stored. */
  today?: { /** When the person’s day began. */ midnight?: number; /** At home and to be used within days. */ soon: readonly string[]; /** Eaten in the last days. */ lately: readonly string[] };
}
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
  if (amount.quantity !== undefined && !(Number.isFinite(amount.quantity) && amount.quantity > 0)) throw new RangeError("Enter an amount above 0");
  const found = list.findByName(name);
  if (!found) {
    const note = name.trim();
    if (!note) throw new Error("Type an ingredient name");
    const key = (s: string) => normalise(s) || s.trim();
    return k.notes.some((n) => key(n) === key(note))
      ? { result: "already_listed", kitchen: k }
      : { result: "kept_as_note", kitchen: { ...k, notes: [...k.notes, note] } };
  }
  if (k.items.some((i) => i.ingredient === found.id && isAtHome(i))) return { result: "already_listed", kitchen: k };
  return {
    result: "added",
    kitchen: { ...k, items: [...k.items.filter((i) => i.ingredient !== found.id), { ingredient: found.id, ...amount }] },
  };
}

/** KIT-05: staples offered in K2, whole spices included, without anything the profile blocks. */
export const staplesToOffer = (safety: SafetyProfile, list: IngredientList) =>
  list.all().filter((i) => i.kind === "staple" && ingredientBlocks(i.id, safety, list).length === 0);
