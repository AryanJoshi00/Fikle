import type { IngredientList } from "./ingredients.ts";
import { toAmount } from "./measure.ts";
import { isAtHome, type Catalogue, type Kitchen, type KitchenItem } from "./person.ts";
import type { SafetyProfile } from "./profile.ts";
import type { Recipe, RecipeLine } from "./recipe.ts";
import { allowedSubstitutes } from "./safety.ts";

export type MatchGroup = "make_it_now" | "almost_there" | "needs_shopping";

export interface Match {
  /** null: nothing useful at home, so it is not a kitchen result. */
  group: MatchGroup | null;
  have: string[];
  missing: string[];
  using: { insteadOf: string; use: string }[];
  /** Share of essential, non-basic ingredients at home, 0 to 1. */
  share: number;
  /** KIT-09 */
  mayNeedMore: string[];
}

/** Everything that counts as being at home, including ticked staples and general names for varieties. */
export function atHome(k: Pick<Kitchen, "items" | "staples">, list: IngredientList): Set<string> {
  const ids = [...k.items.filter(isAtHome).map((i) => i.ingredient), ...k.staples];
  return new Set(ids.flatMap((id) => {
    const general = list.get(id)?.varietyOf;
    return general ? [id, general] : [id];
  }));
}

/** KIT-08: a recorded substitute the person can use. Basics such as oil are assumed to be at home. */
export const substituteAtHome = (l: RecipeLine, home: ReadonlySet<string>, safety: SafetyProfile, list: IngredientList): string | undefined => {
  const options = allowedSubstitutes(l, safety, list).map((s) => s.ingredient);
  return options.find((id) => home.has(id)) ?? options.find((id) => list.get(id)?.kind === "basic");
};

/** KIT-12: a temporary kitchen that never touches the saved one. */
export const oneTimeKitchen = (ingredients: string[], saved: Kitchen, includeStaples: boolean): Kitchen => ({
  items: ingredients.map((ingredient) => ({ ingredient })), staples: includeStaples ? saved.staples : [], notes: [],
});

function shortOf(item: KitchenItem | undefined, r: Recipe, id: string, servings: number): boolean {
  const have = toAmount(item?.quantity, item?.unit);
  if (!have) return false;
  let need = 0;
  for (const l of r.ingredients) {
    if (l.ingredient !== id || l.role !== "essential") continue;
    const a = have.kind === "weight" ? { kind: "weight", value: l.grams } : toAmount(l.quantity, l.unit);
    if (a?.kind !== have.kind) return false; // not comparable, so say nothing
    need += (a.value * servings) / r.servings;
  }
  return have.value < need - 1e-6;
}

export function matchRecipe(
  r: Recipe, kitchen: Kitchen, safety: SafetyProfile, list: IngredientList, servings = r.servings,
): Match {
  const home = atHome(kitchen, list);
  const have: string[] = [];
  const missing: string[] = [];
  const using: Match["using"] = [];
  const mayNeedMore: string[] = [];
  const done = new Set<string>();
  for (const l of r.ingredients) {
    if (l.role !== "essential" || done.has(l.ingredient) || list.get(l.ingredient)?.kind === "basic") continue;
    done.add(l.ingredient);
    if (home.has(l.ingredient)) {
      have.push(l.ingredient);
      if (shortOf(kitchen.items.find((i) => i.ingredient === l.ingredient && isAtHome(i)), r, l.ingredient, servings)) mayNeedMore.push(l.ingredient);
      continue;
    }
    const swap = substituteAtHome(l, home, safety, list);
    if (swap) {
      using.push({ insteadOf: l.ingredient, use: swap });
      // A basic such as oil is assumed, not something this person told us they have, so it earns no credit.
      if (list.get(swap)?.kind !== "basic") have.push(l.ingredient);
    }
    else missing.push(l.ingredient);
  }
  const total = have.length + missing.length;
  const group = missing.length === 0 ? "make_it_now"
    : have.length === 0 ? null
      : missing.length <= 2 ? "almost_there" : "needs_shopping";
  return { group, have, missing, using, mayNeedMore, share: total ? have.length / total : 1 };
}

/** KIT-13: ingredients that appear in the most recipes the person could have. */
export function mostUseful(recipes: readonly Recipe[], kitchen: Kitchen, safety: SafetyProfile, c: Catalogue, limit = 5): string[] {
  const count = new Map<string, number>();
  for (const r of recipes) {
    for (const id of matchRecipe(r, kitchen, safety, c.ingredients).missing) count.set(id, (count.get(id) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([id]) => id);
}
