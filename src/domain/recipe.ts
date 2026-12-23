import * as z from "zod";
import { CUISINES, DIFFICULTIES, EQUIPMENT, MEALS, REGIONS, STYLES, type Cuisine, type Region } from "./vocabulary.ts";
import type { IngredientList } from "./ingredients.ts";

const text = z.string().trim().min(1);
const date = z.iso.date();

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
  difficulty: z.enum(DIFFICULTIES),
  spice: z.enum(["none", "mild", "medium", "hot"]),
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
  }),
});
export type Recipe = z.infer<typeof recipeSchema>;
export type RecipeLine = Recipe["ingredients"][number];

/** Every reason a recipe cannot be published yet (CNT-02 to CNT-07). Empty means ready. */
export function publishingProblems(r: Recipe, list: IngredientList): string[] {
  const out: string[] = [];
  if (!r.record.cookedOn) out.push("Not cooked from these instructions yet");
  if (!r.record.allergenReviewer || !r.record.reviewedOn) out.push("Allergens not checked by a second person");
  else if (r.record.allergenReviewer.trim().toLowerCase() === r.record.author.trim().toLowerCase()) out.push("Reviewer must not be the author");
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
  if (r.status === "published") {
    const problems = publishingProblems(r, list);
    if (problems.length) throw new Error(`${r.id} cannot be published: ${problems.join("; ")}`);
  }
  return r;
}
