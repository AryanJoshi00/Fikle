import { formatNumber, type RecipeUnit } from "./measure.ts";
import type { Recipe } from "./recipe.ts";

export const MIN_SERVINGS = 1;
export const MAX_SERVINGS = 12;

export function checkServings(n: number): number {
  if (!Number.isInteger(n) || n < MIN_SERVINGS || n > MAX_SERVINGS) throw new RangeError("Servings must be a whole number from 1 to 12");
  return n;
}

export interface ScaledAmount { quantity: number | null; unit: RecipeUnit; text: string }

const nearest = (n: number, step: number) => Math.round(n / step) * step;
const words: Partial<Record<RecipeUnit, [string, string]>> = {
  cup: ["cup", "cups"], clove: ["clove", "cloves"], sprig: ["sprig", "sprigs"],
};

/** RCP-05. Scales one amount and rounds it to something a cook can measure. */
export function scaleAmount(
  a: { ingredient: string; quantity: number | null; unit: RecipeUnit }, from: number, to: number,
): ScaledAmount {
  if (a.quantity === null || a.unit === "to_taste") return { quantity: null, unit: "to_taste", text: "to taste" };
  let unit = a.unit;
  let q = (a.quantity * checkServings(to)) / from;
  // Too little to measure in this spoon or cup: step down to a smaller one.
  if (unit === "cup" && q < 0.25) { unit = "tbsp"; q *= 16; }
  if (unit === "tbsp" && q < 0.25) { unit = "tsp"; q *= 3; }
  if (unit === "cup" || unit === "tbsp" || unit === "tsp") {
    q = nearest(q, 0.25);
    if (q === 0) return { quantity: 0, unit, text: "a pinch" };
  } else if (unit === "g" || unit === "ml") {
    q = q > 50 ? nearest(q, 5) : Math.max(1, Math.round(q));
  } else {
    q = a.ingredient === "egg" ? Math.ceil(q - 1e-9) : Math.max(0.5, nearest(q, 0.5));
  }
  const w = words[unit];
  const suffix = unit === "piece" ? "" : ` ${w ? w[q > 1 ? 1 : 0] : unit}`;
  return { quantity: q, unit, text: formatNumber(q) + suffix };
}

export function scaleRecipe(r: Recipe, servings: number) {
  return {
    servings: checkServings(servings),
    ingredients: r.ingredients.map((l) => ({
      ...l,
      amount: scaleAmount(l, r.servings, servings),
      substitutes: l.substitutes.map((s) => ({ ...s, amount: scaleAmount(s, r.servings, servings) })),
    })),
    /** RCP-07 */
    largeBatchNote: servings >= r.servings * 2 ? "Larger batches may need a bigger pan and more time" : undefined,
  };
}
