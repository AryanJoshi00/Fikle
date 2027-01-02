import { addDays, weekDays, weekStart } from "./dates.ts";
import type { Catalogue, Person } from "./person.ts";
import type { SafetyProfile } from "./profile.ts";
import { personOn, rank, suggestible, type Ranked } from "./ranking.ts";
import { RANKING as S } from "./ranking-settings.ts";
import { assess } from "./safety.ts";
import { checkServings } from "./servings.ts";
import { MEALS, type Meal } from "./vocabulary.ts";

export interface PlannedDish {
  id: string; date: string; meal: Meal; recipeId: string; servings: number; cooked: boolean;
  /** Suggested by "Plan my week", so trying other dishes may change it (PLN-14). Anything a person chose is never changed. */
  flexible?: boolean;
}
export type Plan = readonly PlannedDish[];

export const MAX_DISHES = 4;
export const WEEKS_EITHER_SIDE = 4;

export type PlanProblem = "meal_full" | "past_week" | "too_far_ahead" | "not_found" | "blocked" | "duplicate_id" | "unknown_recipe";
export class PlanError extends Error {
  readonly problem: PlanProblem;
  constructor(problem: PlanProblem, message: string) { super(message); this.problem = problem; }
}

const find = (plan: Plan, id: string): PlannedDish => {
  const d = plan.find((x) => x.id === id);
  if (!d) throw new PlanError("not_found", "That dish is no longer in your plan.");
  return d;
};

export function checkEditable(date: string, today: string): void {
  const week = weekStart(date);
  if (week < weekStart(today)) throw new PlanError("past_week", "Past weeks can’t be changed.");
  if (week > addDays(weekStart(today), 7 * WEEKS_EITHER_SIDE)) throw new PlanError("too_far_ahead", "You can plan up to 4 weeks ahead.");
}

/** Cooking one meal together (PLN-12): what is left to cook, without anything the profile blocks. */
export const leftToCook = (plan: Plan, date: string, meal: Meal, safety: SafetyProfile, c: Catalogue): PlannedDish[] => {
  const blocked = blockedRecipes(safety, c);
  return dishesFor(plan, date, meal).filter((d) => !d.cooked && !blocked.has(d.recipeId));
};
export const dishesFor = (plan: Plan, date: string, meal: Meal): PlannedDish[] => plan.filter((d) => d.date === date && d.meal === meal);

function checkRoom(plan: Plan, date: string, meal: Meal, ignoring?: string, adding = 1): void {
  const room = MAX_DISHES - dishesFor(plan, date, meal).filter((d) => d.id !== ignoring).length;
  if (room <= 0) throw new PlanError("meal_full", "This meal already has 4 dishes.");
  if (room < adding) throw new PlanError("meal_full", `This meal has room for ${room} more dish${room === 1 ? "" : "es"}.`);
}

function checkAllowed(recipeId: string, safety: SafetyProfile, c: Catalogue): void {
  const r = c.recipes.find((x) => x.id === recipeId);
  if (!r) throw new PlanError("unknown_recipe", "We can’t find that recipe.");
  if (assess(r, safety, c.ingredients).status === "blocked") throw new PlanError("blocked", "This recipe doesn’t fit your profile.");
}

export interface PlanContext { today: string; safety: SafetyProfile; catalogue: Catalogue }

export function addDish(plan: Plan, dish: Omit<PlannedDish, "cooked"> & { cooked?: boolean }, x: PlanContext): Plan {
  if (plan.some((d) => d.id === dish.id)) throw new PlanError("duplicate_id", "That dish is already in your plan.");
  checkEditable(dish.date, x.today);
  checkRoom(plan, dish.date, dish.meal);
  checkAllowed(dish.recipeId, x.safety, x.catalogue);
  checkServings(dish.servings);
  return [...plan, { ...dish, cooked: dish.cooked ?? false }];
}

/** RCP-13: a whole meal at once. Either every dish is added or none is. */
export function addDishes(plan: Plan, dishes: readonly Omit<PlannedDish, "cooked">[], x: PlanContext): Plan {
  const [first] = dishes;
  if (first) checkRoom(plan, first.date, first.meal, undefined, dishes.length);
  return dishes.reduce((p, d) => addDish(p, d, x), plan);
}

/** Changes one dish and leaves every other dish exactly as it was (PLN-06). */
const change = (plan: Plan, id: string, edit: Partial<PlannedDish>): Plan => plan.map((d) => (d.id === id ? { ...d, ...edit } : d));

export function moveDish(plan: Plan, id: string, date: string, meal: Meal, today: string): Plan {
  const d = find(plan, id);
  checkEditable(d.date, today);
  checkEditable(date, today);
  checkRoom(plan, date, meal, id);
  return keepDish(change(plan, id, { date, meal }), id);
}

export function replaceDish(plan: Plan, id: string, recipeId: string, x: PlanContext): Plan {
  checkEditable(find(plan, id).date, x.today);
  checkAllowed(recipeId, x.safety, x.catalogue);
  return keepDish(change(plan, id, { recipeId, cooked: false }), id);
}
/** PLN-14: a kept dish stays when the rest of the week is changed. */
export const keepDish = (plan: Plan, id: string, keep = true): Plan => plan.map(({ flexible, ...d }) => ((d.id === id ? !keep : flexible) ? { ...d, flexible: true } : d));

export function setServings(plan: Plan, id: string, servings: number, today: string): Plan {
  checkEditable(find(plan, id).date, today);
  return change(plan, id, { servings: checkServings(servings) });
}

export interface Removal { removed: PlannedDish; index: number }
export function removeDish(plan: Plan, id: string, today: string): Removal & { plan: Plan } {
  const removed = find(plan, id);
  checkEditable(removed.date, today);
  return { plan: plan.filter((d) => d.id !== id), removed, index: plan.indexOf(removed) };
}

/**
 * Undoes a removal and puts the dish back in its place. It skips the profile check on purpose:
 * a dish that was already unavailable comes back unavailable, exactly as it was (SAF-04).
 */
export function undoRemove(plan: Plan, { removed, index }: Removal, today: string): Plan {
  if (plan.some((d) => d.id === removed.id)) throw new PlanError("duplicate_id", "That dish is already in your plan.");
  checkEditable(removed.date, today);
  checkRoom(plan, removed.date, removed.meal);
  return [...plan.slice(0, index), removed, ...plan.slice(index)];
}

export interface Repeat { plan: Plan; added: string[]; leftOut: string[] }
/**
 * PLN-10: copies the week before into this one, day for day. It only ever adds. Days that have passed, full meals and
 * dishes already there are left alone, and recipes that no longer fit the profile are left out.
 */
export function repeatWeek(plan: Plan, week: string, newId: () => string, x: PlanContext): Repeat {
  const start = weekStart(week), before = addDays(start, -7), blocked = blockedRecipes(x.safety, x.catalogue);
  checkEditable(start, x.today);
  const out: Repeat = { plan, added: [], leftOut: [] };
  for (const d of plan) {
    const date = addDays(d.date, 7);
    if (weekStart(d.date) !== before || date < x.today) continue;
    if (blocked.has(d.recipeId)) { out.leftOut.push(d.recipeId); continue; }
    const there = dishesFor(out.plan, date, d.meal);
    if (there.length >= MAX_DISHES || there.some((e) => e.recipeId === d.recipeId)) continue;
    const id = newId();
    out.plan = [...out.plan, { id, date, meal: d.meal, recipeId: d.recipeId, servings: d.servings, cooked: false }];
    out.added.push(id);
  }
  return out;
}

/** Allowed in past weeks too (PLN-09). */
export function markCooked(plan: Plan, id: string, cooked = true): Plan {
  find(plan, id);
  return change(plan, id, { cooked });
}

export interface PlanWeek {
  start: string; editable: boolean; hasPrevious: boolean; hasNext: boolean;
  days: { date: string; isToday: boolean; meals: { meal: Meal; dishes: (PlannedDish & { unavailable: boolean })[]; full: boolean }[] }[];
}

/** PLN-01 and PLN-02. A switched-off meal still shows if it already holds dishes. */
export function planWeek(plan: Plan, date: string, extraMeals: readonly Meal[], x: PlanContext): PlanWeek {
  const start = weekStart(date);
  const now = weekStart(x.today);
  const blocked = blockedRecipes(x.safety, x.catalogue);
  return {
    start, editable: start >= now && start <= addDays(now, 7 * WEEKS_EITHER_SIDE),
    hasPrevious: start > addDays(now, -7 * WEEKS_EITHER_SIDE), hasNext: start < addDays(now, 7 * WEEKS_EITHER_SIDE),
    days: weekDays(start).map((day) => ({
      date: day, isToday: day === x.today,
      meals: MEALS
        .map((meal) => ({ meal, dishes: dishesFor(plan, day, meal).map((d) => ({ ...d, unavailable: blocked.has(d.recipeId) })) }))
        .filter(({ meal, dishes }) => ["breakfast", "lunch", "dinner"].includes(meal) || extraMeals.includes(meal) || dishes.length > 0)
        .map((m) => ({ ...m, full: m.dishes.length >= MAX_DISHES })),
    })),
  };
}

/** Includes recipes that no longer exist, so they are never treated as fine. */
function blockedRecipes(safety: SafetyProfile, c: Catalogue): { has: (id: string) => boolean } {
  const fine = new Set(c.recipes.filter((r) => assess(r, safety, c.ingredients).status !== "blocked").map((r) => r.id));
  return { has: (id) => !fine.has(id) };
}

/** PLN-07 and REC-07 */
export function planSuggestions(plan: Plan, date: string, meal: Meal, p: Person, c: Catalogue): Ranked[] {
  const days = weekDays(date);
  /** Main ingredient to the evenings it is used. Two paneer dishes in one dinner count once. */
  const dinners = new Map<string, Set<string>>();
  for (const d of plan) {
    if (d.meal !== "dinner" || !days.includes(d.date)) continue;
    const main = c.recipes.find((r) => r.id === d.recipeId)?.mainIngredient;
    if (main) dinners.set(main, (dinners.get(main) ?? new Set()).add(d.date));
  }
  const already = new Set(plan.filter((d) => d.date === date).map((d) => d.recipeId));
  const options = suggestible(p, c, "plan_suggestions").filter((r) => r.meals.includes(meal) && !already.has(r.id));
  return rank(options, personOn(p, date), c, (r) => ((dinners.get(r.mainIngredient)?.size ?? 0) >= S.repeatedDinnerAfter ? S.repeatedDinnerIngredient : 0));
}

/** SAF-04 and SET-02: what a profile change would newly make unavailable. */
export function profileChangeImpact(before: SafetyProfile, after: SafetyProfile, saved: readonly string[], plan: Plan, today: string, c: Catalogue) {
  const was = blockedRecipes(before, c);
  const willBe = blockedRecipes(after, c);
  const newly = (id: string) => willBe.has(id) && !was.has(id);
  const savedRecipes = saved.filter(newly);
  const plannedDishes = plan.filter((d) => d.date >= today && !d.cooked && newly(d.recipeId));
  const s = savedRecipes.length, n = plannedDishes.length;
  return {
    savedRecipes, plannedDishes: plannedDishes.map((d) => d.id),
    message: s + n ? `This affects ${s} saved recipe${s === 1 ? "" : "s"} and ${n} planned dish${n === 1 ? "" : "es"}.` : undefined,
  };
}
