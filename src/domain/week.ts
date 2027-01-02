import { EATEN_AT } from "./ahead.ts";
import { addDays, weekStart } from "./dates.ts";
import type { Clock } from "./home.ts";
import { NOW_MEALS, place, suits, type NowMeal } from "./now.ts";
import { cuisineKey, type Catalogue, type Person } from "./person.ts";
import { checkEditable, dishesFor, PlanError, type Plan, type PlannedDish } from "./plan.ts";
import { isAsleep, personOn, rank, suggestible, type Ranked } from "./ranking.ts";
import { RANKING as S } from "./ranking-settings.ts";
import type { Recipe } from "./recipe.ts";
import { checkServings } from "./servings.ts";
import { totalMinutes } from "./timing.ts";

export interface Slot { date: string; meal: NowMeal; servings: number }
const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
/** Minutes from now until this meal. Negative once it has passed. */
export const minutesUntil = (date: string, meal: NowMeal, clock: Clock): number => (daysBetween(clock.day, date) * 24 + EATEN_AT[meal] - clock.hour) * 60;
export const slotsFor = (days: readonly string[], meals: readonly NowMeal[], servings: number, clock: Clock): Slot[] =>
  [...new Set(days)].sort().flatMap((date) => NOW_MEALS.filter((m) => meals.includes(m)).map((meal) => ({ date, meal, servings }))).filter((s) => minutesUntil(s.date, s.meal, clock) > 0);

export interface Filled { plan: Plan; added: PlannedDish[]; /** Meals nothing was left for. */ empty: number }
/**
 * PLN-13: one dish for each empty meal. Meals that already hold something are left alone. No dish comes twice in a week
 * unless there is nothing else, and then never on days next to each other.
 */
export function fillWeek(plan: Plan, slots: readonly Slot[], p: Person, c: Catalogue, clock: Clock, newId: () => string, avoid: ReadonlySet<string> = new Set(), random: () => number = Math.random): Filled {
  const could = suggestible(p, c, "plan_suggestions"), onDay = new Map<string, Ranked[]>(), byId = new Map(c.recipes.map((r) => [r.id, r]));
  const out: Filled = { plan, added: [], empty: 0 };
  const rankedFor = (date: string) => { const r = onDay.get(date) ?? rank(could, personOn(p, date), c); onDay.set(date, r); return r; };
  for (const { date, meal, servings } of slots) {
    checkEditable(date, clock.day); checkServings(servings);
    if (dishesFor(out.plan, date, meal).length) continue;
    const week = weekStart(date), others = out.plan.filter((d) => weekStart(d.date) === week || Math.abs(daysBetween(d.date, date)) === 1)
      .flatMap((d) => { const r = byId.get(d.recipeId); return r ? [{ r, near: Math.abs(daysBetween(d.date, date)) <= 1, same: d.date === date, before: d.date === addDays(date, -1) }] : []; });
    const score = (r: Recipe): number => others.reduce((n, o) => n
      + (o.r.id === r.id ? S.week.repeat : 0) + (o.r.mainIngredient === r.mainIngredient ? (o.near ? S.week.mainNear : S.week.main) : 0)
      + (cuisineKey(o.r) === cuisineKey(r) ? (o.same ? S.week.cuisineSameDay : S.week.cuisine) : 0)
      + (o.before && r.usesLeftover.some((u) => o.r.leaves.includes(u.food)) ? S.week.leftover : 0), 0)
      + (isAsleep(p, r.id, clock.now) ? S.week.resting : 0) + (avoid.has(r.id) ? S.week.avoid : 0) + random() * S.week.jitter;
    const fits = rankedFor(date).filter(({ recipe: r }) => suits(r, meal) && place(r, meal) < 2 && totalMinutes(r) <= minutesUntil(date, meal, clock) && !others.some((o) => o.near && o.r.id === r.id));
    const best = fits.map((x) => ({ r: x.recipe, n: x.score + score(x.recipe) - place(x.recipe, meal) * 20 })).sort((a, b) => b.n - a.n)[0];
    if (!best) { out.empty++; continue; }
    const dish: PlannedDish = { id: newId(), date, meal, recipeId: best.r.id, servings, cooked: false, flexible: true };
    out.plan = [...out.plan, dish]; out.added.push(dish);
  }
  return out;
}

export interface Changed extends Filled { removed: PlannedDish[] }
const canChange = (d: PlannedDish, clock: Clock) => !d.cooked && d.date >= clock.day && (NOW_MEALS as readonly string[]).includes(d.meal) && minutesUntil(d.date, d.meal as NowMeal, clock) > 0;
/** PLN-14: new dishes in place of the suggested ones. Kept, cooked and past dishes stay exactly as they are. */
export function tryOthers(plan: Plan, week: string, p: Person, c: Catalogue, clock: Clock, newId: () => string, random?: () => number): Changed {
  const gone = plan.filter((d) => d.flexible && weekStart(d.date) === weekStart(week) && canChange(d, clock));
  return swap(plan, gone, p, c, clock, newId, random);
}
/** PLN-15: another dish for one meal, whether it was suggested or chosen. */
export function tryAnother(plan: Plan, id: string, p: Person, c: Catalogue, clock: Clock, newId: () => string, random?: () => number): Changed {
  const d = plan.find((x) => x.id === id);
  if (!d) throw new PlanError("not_found", "That dish is no longer in your plan.");
  const old = c.recipes.find((r) => r.id === d.recipeId);
  // Something that does the same job: a side for a side, bread for bread.
  if (!canChange(d, clock)) throw new PlanError("past_week", "This meal has passed, so it can’t be changed.");
  const same = old && place(old, d.meal as NowMeal) ? c.recipes.filter((r) => r.dishType === old.dishType && r.meals.includes(d.meal)) : undefined;
  if (!same) return swap(plan, [d], p, c, clock, newId, random);
  const there = new Set(plan.filter((x) => x.date === d.date).map((x) => x.recipeId));
  const ranked = rank(suggestible(p, c, "plan_suggestions").filter((r) => same.includes(r) && !there.has(r.id) && totalMinutes(r) <= minutesUntil(d.date, d.meal as NowMeal, clock)), personOn(p, d.date), c);
  const awake = ranked.filter((x) => !isAsleep(p, x.recipe.id, clock.now)), options = (awake.length ? awake : ranked).slice(0, 4);
  const pick = options[Math.floor((random ?? Math.random)() * options.length)];
  if (!pick) return { plan, added: [], removed: [], empty: 1 };
  const next: PlannedDish = { ...d, id: newId(), recipeId: pick.recipe.id };
  return { plan: plan.map((x) => (x === d ? next : x)), added: [next], removed: [d], empty: 0 };
}
function swap(plan: Plan, gone: readonly PlannedDish[], p: Person, c: Catalogue, clock: Clock, newId: () => string, random = Math.random): Changed {
  const was = new Set(gone.map((d) => d.recipeId));
  const added: PlannedDish[] = [], removed: PlannedDish[] = []; let now: Plan = plan.filter((d) => !gone.includes(d)), empty = 0;
  for (const d of [...gone].sort((a, b) => a.date.localeCompare(b.date) || EATEN_AT[a.meal as NowMeal] - EATEN_AT[b.meal as NowMeal])) {
    // Whatever else is in this meal, such as a raita someone added, stays. The dish itself can't come straight back.
    const beside = dishesFor(now, d.date, d.meal), not = [d, ...beside].map((x) => x.recipeId);
    const who = { ...p, activity: { ...p.activity, neverRecommend: [...p.activity.neverRecommend, ...not] } };
    const next = fillWeek(now.filter((x) => !beside.includes(x)), [{ date: d.date, meal: d.meal as NowMeal, servings: d.servings }], who, c, clock, newId, was, random).added[0];
    if (!next) { now = [...now, d]; empty++; continue; } // nothing else fits, so leave it
    const { flexible, ...plain } = next, kept: PlannedDish = d.flexible ? next : plain;
    added.push(kept); removed.push(d); now = [...now, kept];
  }
  const order = new Map(removed.map((d, i) => [d.id, added[i]!]));
  return { plan: plan.map((d) => order.get(d.id) ?? d), added, removed, empty };
}
