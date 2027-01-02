import * as z from "zod";
import { CUISINES, DIFFICULTIES, EQUIPMENT, MEALS, REGIONS, SPICES, STYLES, WAITS, WRITTEN_MOODS, type Cuisine, type Region } from "./vocabulary.ts";
import type { IngredientList } from "./ingredients.ts";
import { LEFTOVERS } from "./leftover-foods.ts";

const text = z.string().trim().min(1);
const date = z.iso.date();

/** Waiting this long, in minutes, has to be thought of before the day itself (HOM-11). */
export const START_AHEAD_FROM = 180;

export const UNITS = ["g", "ml", "piece", "tsp", "tbsp", "cup", "clove", "sprig", "to_taste"] as const;

const amount = {
  ingredient: text,
  /** What the cook sees. null only for "to taste". */
  quantity: z.number().positive().nullable(),
  unit: z.enum(UNITS),
  /** Weight in grams, used for nutrition and shopping (TEC-02). */
  grams: z.number().nonnegative(),
};

const line = z.strictObject({
  ...amount,
  preparation: text.optional(),
  role: z.enum(["essential", "optional", "garnish"]),
  substitutes: z.array(z.strictObject({ ...amount, effect: text })).default([]),
}).refine((l) => (l.unit === "to_taste") === (l.quantity === null), "Only 'to taste' has no quantity");

export const recipeSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  status: z.enum(["draft", "published"]),
  name: text,
  otherNames: z.array(text),
  description: text,
  cuisine: z.enum(Object.keys(CUISINES) as [Cuisine, ...Cuisine[]]),
  region: z.enum(Object.keys(REGIONS) as [Region, ...Region[]]).optional(),
  photo: z.strictObject({ file: text, description: text, rights: text }).nullable(),
  meals: z.array(z.enum(MEALS)).min(1),
  dishType: z.enum(["main", "side", "bread_or_rice", "breakfast", "snack", "dessert"]),
  style: z.enum(STYLES),
  mainIngredient: text,
  servings: z.int().min(1).max(12),
  yield: text.optional(),
  minutes: z.strictObject({
    prep: z.int().nonnegative(),
    cook: z.int().nonnegative(),
    /** Hands-off soaking or resting. Shown separately, never hidden inside the total. */
    waiting: z.int().nonnegative(),
  }),
  /** What has to be done long before cooking, as a short instruction: "Soak the rajma". Needed when the wait is 3 hours or more. */
  startAhead: text.max(60).optional(),
  /** What the waiting is for, in order (RCP-14). Together they make up `minutes.waiting`. */
  waits: z.array(z.strictObject({
    kind: z.enum(WAITS), /** "the rajma" */ what: text.max(40), minutes: z.int().positive(),
    /** It can be left overnight without harm. */ overnight: z.boolean().default(false),
    /** Where it must be kept: always in the fridge, or only if left overnight. */ fridge: z.enum(["always", "overnight"]).optional(),
    /** It happens after cooking, just before eating. */ serving: z.boolean().default(false),
  })).default([]),
  moods: z.array(z.enum(WRITTEN_MOODS)).default([]),
  /** Plain cooked food that is easy to make extra of while cooking this (RCP-15). */
  leaves: z.array(z.enum(LEFTOVERS)).default([]),
  /** Cooked food this recipe can start from, and how (KIT-18). */
  usesLeftover: z.array(z.strictObject({ food: z.enum(LEFTOVERS), how: text.max(140) })).default([]),
  difficulty: z.enum(DIFFICULTIES),
  spice: z.enum(SPICES),
  equipment: z.array(z.strictObject({
    needs: z.enum(EQUIPMENT),
    alternative: z.strictObject({
      needs: z.array(z.enum(EQUIPMENT)), method: text, verified: z.boolean(),
    }).optional(),
  })),
  utensils: z.array(text),
  ingredients: z.array(line).min(1),
  method: z.array(text).min(1),
  tips: z.array(text),
  storage: text,
  variations: z.array(text),
  serveWith: z.array(text),
  /** Ids of other recipes that make a meal with this one (RCP-13). Checked together in `checkPairings`. */
  goesWith: z.array(text).max(6).default([]),
  safetyNotes: z.array(text),
  videos: z.array(z.strictObject({
    url: z.url(), title: text, channel: text, language: text,
    /** Ingredient ids used in the video but not in this recipe (VID-02). */
    alsoUses: z.array(text), lastChecked: date,
  })).max(3),
  record: z.strictObject({
    author: text,
    sources: z.array(z.strictObject({ url: z.url(), usedFor: text })).min(3),
    researchedOn: date,
    decisions: z.array(text),
    cookedOn: date.nullable(),
    allergenReviewer: text.nullable(),
    reviewedOn: date.nullable(),
    /** What the reviewer checked, from `allergenFingerprint`. If the ingredients change later, the check no longer counts. */
    reviewedVersion: text.nullable().default(null),
  }),
});
export type Recipe = z.infer<typeof recipeSchema>;
/** `chole.webp` is 1200 pixels wide and `chole-small.webp` 480. */
export const smallPhoto = (file: string): string => file.replace(/(\.[a-z]+)$/, "-small$1");
export type RecipeLine = Recipe["ingredients"][number];

/**
 * A short code for everything the allergen check covers: the ingredients, optional ones and substitutes included,
 * and what Fickle has recorded about each. It changes if any of those change.
 */
export function allergenFingerprint(r: Recipe, list: IngredientList): string {
  const ids = [...new Set([...r.ingredients.flatMap((l) => [l.ingredient, ...l.substitutes.map((s) => s.ingredient)]), ...r.videos.flatMap((v) => v.alsoUses)])].sort();
  const text = JSON.stringify(ids.map((id) => { const i = list.get(id); return i ? [id, [...i.allergens].sort(), [...i.allTraits].sort(), [...i.sources].sort(), [...i.possibleSources].sort()] : [id]; }));
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const ch = text.charCodeAt(i); a = Math.imul(a ^ ch, 2654435761); b = Math.imul(b ^ ch, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `v1-${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}

/** Every reason a recipe cannot be published yet (CNT-02 to CNT-07). Empty means ready. */
export function publishingProblems(r: Recipe, list: IngredientList): string[] {
  const out: string[] = [];
  if (!r.record.cookedOn) out.push("Not cooked from these instructions yet");
  if (!r.record.allergenReviewer || !r.record.reviewedOn) out.push("Allergens not checked by a second person");
  else if (r.record.allergenReviewer.trim().toLowerCase() === r.record.author.trim().toLowerCase()) out.push("Reviewer must not be the author");
  else if (r.record.reviewedVersion !== allergenFingerprint(r, list)) out.push("Ingredients changed since the allergen check, so it needs checking again");
  if (!r.photo) out.push("No photo");
  if (r.equipment.some((e) => e.alternative && !e.alternative.verified)) out.push("Alternative method not tested");
  for (const l of r.ingredients) {
    const unknown = [...(list.get(l.ingredient)?.allergens ?? [])].filter(([, s]) => s === "unknown");
    if (unknown.length) out.push(`${l.ingredient}: allergen status unknown for ${unknown.map(([a]) => a).join(", ")}`);
  }
  return out;
}

/** Reads one recipe and refuses anything malformed, mis-referenced or wrongly marked published. */
export function readRecipe(input: unknown, list: IngredientList): Recipe {
  const r = recipeSchema.parse(input);
  const refs = [
    r.mainIngredient,
    ...r.ingredients.flatMap((l) => [l.ingredient, ...l.substitutes.map((s) => s.ingredient)]),
    ...r.videos.flatMap((v) => v.alsoUses),
  ];
  for (const id of refs) if (!list.get(id)) throw new Error(`${r.id}: unknown ingredient ${id}`);
  if (r.region && r.cuisine !== "Indian") throw new Error(`${r.id}: only Indian recipes have a region`);
  if (!r.ingredients.some((l) => l.ingredient === r.mainIngredient)) throw new Error(`${r.id}: main ingredient is not in the ingredient list`);
  if ((r.minutes.waiting >= START_AHEAD_FROM) !== (r.startAhead !== undefined)) throw new Error(`${r.id}: startAhead goes with a wait of ${START_AHEAD_FROM} minutes or more`);
  if (r.waits.length && r.waits.reduce((n, w) => n + w.minutes, 0) !== r.minutes.waiting) throw new Error(`${r.id}: waits must add up to the waiting time`);
  if (r.status === "published") {
    const problems = publishingProblems(r, list);
    if (problems.length) throw new Error(`${r.id} cannot be published: ${problems.join("; ")}`);
  }
  return r;
}

/** RCP-13: every pairing must lead to another real recipe, once. */
export function checkPairings(recipes: readonly Recipe[]): void {
  const ids = new Set(recipes.map((r) => r.id));
  for (const r of recipes) {
    for (const id of r.goesWith) if (id === r.id || !ids.has(id)) throw new Error(`${r.id}: goesWith has ${id}, which isn't another recipe`);
    if (new Set(r.goesWith).size !== r.goesWith.length) throw new Error(`${r.id}: goesWith has the same recipe twice`);
  }
}
/** Recipes that go with this one, whichever of the two says so. The recipe's own choices come first. */
export const pairings = (r: Recipe, recipes: readonly Recipe[]): Recipe[] => [
  ...r.goesWith.flatMap((id) => recipes.filter((o) => o.id === id)),
  ...recipes.filter((o) => o.goesWith.includes(r.id) && !r.goesWith.includes(o.id)),
];
