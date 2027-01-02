import { CENTRE, type Clock } from "./home.ts";
import type { Catalogue, Person } from "./person.ts";
import { isAsleep, rank, restsAfterEating, suggestible, type Ranked } from "./ranking.ts";
import type { Recipe } from "./recipe.ts";
import { needsAhead } from "./timing.ts";

/** "Find something to eat right now" (NOW-01 to NOW-06). */
export const NOW_MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type NowMeal = (typeof NOW_MEALS)[number];
export const NOW_USES = ["have", "few", "any"] as const;
export type NowUse = (typeof NOW_USES)[number];
/** "A few" more ingredients to buy. */
export const FEW = 3;

/** Snacks covers sweet things too, because people think of both as "something to nibble". */
export const suits = (r: Recipe, meal: NowMeal): boolean => r.meals.includes(meal) || (meal === "snack" && r.meals.includes("dessert"));
/** Lower comes first: a dish that is a meal by itself, then rice and breads. Sides are never offered alone. */
export const place = (r: Recipe, meal: NowMeal): number => (meal === "snack" ? 0 : r.dishType === "side" ? 2 : (CENTRE[meal] ?? []).includes(r.dishType) ? 0 : 1);

export interface Deck { dishes: Ranked[]; /** Passed over for now. They can be brought back. */ passed: number }
export function nowDeck(p: Person, c: Catalogue, clock: Clock, meal: NowMeal, use: NowUse, again = false): Deck {
  const fits = rank(suggestible(p, c, "home").filter((r) => suits(r, meal) && place(r, meal) < 2), p, c)
    .filter((x) => use === "any" || (use === "have" ? x.match.group === "make_it_now" : x.match.missing.length <= FEW));
  const awake = fits.filter((x) => !isAsleep(p, x.recipe.id, clock.now));
  const passed = fits.filter((x) => isAsleep(p, x.recipe.id, clock.now) && !restsAfterEating(p, x.recipe.id, clock.now));
  const order = (x: Ranked) => Number(needsAhead(x.recipe)) * 10 + (use === "few" ? x.match.missing.length : 0) + place(x.recipe, meal) * 5;
  return { dishes: [...awake, ...(again ? passed : [])].sort((a, b) => order(a) - order(b)), passed: again ? 0 : passed.length };
}
