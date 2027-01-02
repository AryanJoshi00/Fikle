import { cuisineKey, type Catalogue, type Person } from "./person.ts";
import { rank, suggestible, type Ranked } from "./ranking.ts";
import { RANKING as S } from "./ranking-settings.ts";
import type { Recipe } from "./recipe.ts";

/** DIS-15: "Show me something similar". */
export const alike = (a: Recipe, b: Recipe): number => (a.mainIngredient === b.mainIngredient ? S.alike.main : 0) + (a.dishType === b.dishType ? S.alike.type : 0)
  + (cuisineKey(a) === cuisineKey(b) ? S.alike.cuisine : 0) + a.moods.filter((m) => b.moods.includes(m)).length * S.alike.mood;
const close = (r: Recipe, others: readonly Recipe[]) => others.filter((o) => o.id !== r.id && alike(r, o) >= S.alike.least).sort((a, b) => alike(r, b) - alike(r, a));
export const closest = (r: Recipe, others: readonly Recipe[], limit = 6): string[] => close(r, others).slice(0, limit).map((o) => o.id);

export function similarTo(r: Recipe, p: Person, c: Catalogue, limit = 12): Ranked[] {
  const near = close(r, suggestible(p, c, "home")).slice(0, limit);
  return rank(near, p, c, (o) => alike(r, o));
}
