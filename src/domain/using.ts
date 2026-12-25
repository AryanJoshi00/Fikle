import type { IngredientList } from "./ingredients.ts";
import { setAmount, setFinished, type KitchenAmount } from "./kitchen.ts";
import { amountText, toAmount, type Kind } from "./measure.ts";
import { isAtHome, type Kitchen, type KitchenItem } from "./person.ts";
import type { Recipe, RecipeLine } from "./recipe.ts";
import { checkServings } from "./servings.ts";

/** What cooking a recipe takes out of the kitchen (KIT-16). Only amounts that can truly be compared: never a guess. */
export interface Use {
  ingredient: string; was: KitchenAmount;
  /** null: nothing is left. */
  left: KitchenAmount | null;
  /** False when it may not have been used at all: an optional ingredient, or one of two kinds of rice at home. */
  sure: boolean;
}

/** Whole grams, quarter pieces. A little that is left never rounds down to nothing. */
function tidy(kind: Kind, value: number, unit: KitchenAmount["unit"]): KitchenAmount | null {
  if (value <= 1e-6) return null;
  const to = (n: number, step: number) => Number((Math.max(1, Math.round(n / step)) * step).toFixed(2));
  if (kind === "weight" || kind === "volume") {
    const [small, large] = kind === "weight" ? ["g", "kg"] as const : ["ml", "l"] as const;
    if (unit === large && value >= 1000) return { quantity: to(value / 1000, 0.01), unit: large };
    if (unit === small || unit === large) return { quantity: to(value, value < 10 ? 0.1 : 1), unit: small };
    return { quantity: to(value / toAmount(1, unit)!.value, 0.05), unit };
  }
  return { quantity: to(value, 0.25), unit };
}

/** How much of `have` the lines need, in the same measure, or undefined if the two cannot be compared. */
function needed(lines: readonly RecipeLine[], have: { kind: Kind }, gramsPerMl: number | undefined): number | undefined {
  const grams = lines.reduce((n, l) => n + l.grams, 0);
  if (have.kind === "weight") return grams;
  if (have.kind === "volume" && gramsPerMl) return grams / gramsPerMl;
  let sum = 0;
  for (const l of lines) {
    const a = toAmount(l.quantity, l.unit);
    if (a?.kind !== have.kind) return undefined;
    sum += a.value;
  }
  return sum;
}

export function amountsUsed(r: Recipe, servings: number, k: Kitchen, list: IngredientList): Use[] {
  const by = checkServings(servings) / r.servings, home = k.items.filter(isAtHome), listed = new Set(home.map((i) => i.ingredient));
  const uses = (i: KitchenItem, id: string) => i.ingredient === id || (list.get(i.ingredient)?.varietyOf === id && !listed.has(id)); // basmati does for rice
  return home.flatMap((item): Use[] => {
    const have = toAmount(item.quantity, item.unit), all = r.ingredients.filter((l) => uses(item, l.ingredient));
    if (!have || !all.length) return [];
    const surely = all.filter((l) => l.role !== "optional");
    const need = needed(surely.length ? surely : all, have, list.get(item.ingredient)?.gramsPerMl);
    if (!need) return [];
    const was = { quantity: item.quantity!, unit: item.unit! }, left = tidy(have.kind, have.value - need * by, was.unit);
    if (left && left.quantity === was.quantity && left.unit === was.unit) return [];
    const rivals = home.filter((o) => o !== item && all.some((l) => uses(o, l.ingredient)));
    return [{ ingredient: item.ingredient, was, left, sure: surely.length > 0 && !rivals.length }];
  });
}

/**
 * Takes off what was used. `seen` is what the person was shown: anything whose amount has changed since is left alone,
 * so sending the same answer twice cannot take the food off twice.
 */
export function takeUsed(k: Kitchen, r: Recipe, servings: number, seen: readonly ({ ingredient: string } & KitchenAmount)[], list: IngredientList): Kitchen {
  return amountsUsed(r, servings, k, list).reduce((x, u) => {
    if (!seen.some((s) => s.ingredient === u.ingredient && s.quantity === u.was.quantity && s.unit === u.was.unit)) return x;
    return u.left ? setAmount(x, u.ingredient, u.left) : setFinished(x, u.ingredient, true);
  }, k);
}

/** R6: everything of this recipe that is at home. `amounts` can be worked out, `finished` can only be ticked. */
export interface UsedView {
  recipe: string; servings: number;
  amounts: ({ id: string; name: string; text: string; sure: boolean } & KitchenAmount)[];
  finished: { id: string; name: string }[];
}
export function whatWasUsed(r: Recipe, servings: number, k: Kitchen, list: IngredientList): UsedView {
  const uses = amountsUsed(r, servings, k, list), all = new Set(r.ingredients.map((l) => l.ingredient)), name = (id: string) => list.get(id)?.name ?? id;
  const home = [...new Set([...k.items.filter(isAtHome).map((i) => i.ingredient), ...k.staples])].filter((id) => all.has(id) || all.has(list.get(id)?.varietyOf ?? ""));
  return {
    recipe: r.id, servings,
    amounts: uses.map((u) => ({
      id: u.ingredient, name: name(u.ingredient), ...u.was, sure: u.sure,
      text: `${u.left ? `${amountText(u.left.quantity, u.left.unit)} left` : "All used"}, was ${amountText(u.was.quantity, u.was.unit)}`,
    })),
    finished: home.filter((id) => !uses.some((u) => u.ingredient === id && !u.left)).map((id) => ({ id, name: name(id) })),
  };
}
