"use server";
import * as z from "zod";
import { act } from "../server/act.ts";
import * as s from "../server/service.ts";
import { amountSchema } from "../domain/kitchen.ts";
import { NOW_MEALS } from "../domain/now.ts";
import { NOT_NOW_REASONS } from "../domain/person.ts";
import { MEALS } from "../domain/vocabulary.ts";
import { APP_VERSION } from "../version.ts";

/** Recipes, kitchen, plan, shopping and settings. Every input is checked again here, whatever the screen sent. */
const id = z.string().min(1).max(80);
const ids = z.array(id).max(300);
const on = z.boolean();
const servings = z.int().min(1).max(12);
const day = z.iso.date();
const meal = z.enum(MEALS);
const rating = z.enum(["loved", "liked", "okay", "not_liked"]).nullable();
function amount(input: unknown) {
  if (input === undefined || input === null) return undefined;
  const p = amountSchema.safeParse(input);
  if (!p.success) throw new s.UserError(p.error.issues[0]!.message);
  return p.data;
}

export async function saveRecipeAction(recipe: string) { return act((x) => s.saveRecipe(x, id.parse(recipe), true)); }
export async function unsaveRecipeAction(recipe: string) { return act((x) => s.unsaveRecipe(x, id.parse(recipe))); }
export async function restoreSavedAction(recipe: string, at: number) { return act((x) => s.restoreSaved(x, id.parse(recipe), z.number().positive().parse(at))); }
export async function notNowAction(recipe: string, reason?: string) { return act((x) => s.notNow(x, id.parse(recipe), z.enum(NOT_NOW_REASONS).optional().parse(reason))); }
const earlier = z.strictObject({ at: z.number().positive(), reason: z.enum(NOT_NOW_REASONS).nullable() }).nullish();
/** The swiping screen (NOW-03) keeps its own place, so these don't load the page again behind it. */
export async function swipeAction(recipe: string, choice: "like" | "pass" | "never" | "undo_like" | "undo_pass" | "undo_never", reason?: string, was?: unknown) {
  const r = id.parse(recipe), why = z.enum(NOT_NOW_REASONS).default("passed").parse(reason);
  return act<unknown>((x) => ({
    like: () => s.saveRecipe(x, r, true), pass: () => s.notNow(x, r, why), never: () => s.neverRecommend(x, r, true),
    undo_like: () => s.unsaveRecipe(x, r), undo_pass: () => s.undoNotNow(x, r, earlier.parse(was)), undo_never: () => s.neverRecommend(x, r, false),
  })[z.enum(["like", "pass", "never", "undo_like", "undo_pass", "undo_never"]).parse(choice)](), { refresh: false });
}
export async function undoNotNowAction(recipe: string, was?: unknown) { return act((x) => s.undoNotNow(x, id.parse(recipe), earlier.parse(was))); }
export async function neverRecommendAction(recipe: string, yes: boolean) { return act((x) => s.neverRecommend(x, id.parse(recipe), on.parse(yes))); }
export async function rateAction(recipe: string, value: string | null, reason?: string) {
  return act((x) => s.rate(x, id.parse(recipe), rating.parse(value), z.enum(s.RATING_REASONS).optional().parse(reason)));
}
export async function cookedAction(recipe: string, n: number) { return act((x) => s.cookedRecipe(x, id.parse(recipe), servings.parse(n))); }
export async function noteOnRecipeAction(recipe: string, text: string) { return act((x) => s.noteOnRecipe(x, id.parse(recipe), z.string().max(20_000).parse(text))); }
export async function undoCookedAction(event: string) { return act((x) => s.undoCooked(x, z.uuid().parse(event))); }

export async function addIngredientAction(name: string, quantity?: unknown) { return act((x) => s.addIngredient(x, z.string().parse(name), amount(quantity))); }
export async function addManyAction(list: string[]) { return act((x) => s.addManyToKitchen(x, ids.parse(list))); }
export async function editIngredientAction(food: string, quantity?: unknown) { return act((x) => s.editIngredient(x, id.parse(food), amount(quantity))); }
export async function dateIngredientAction(food: string, useBy?: string) { return act((x) => s.dateIngredient(x, id.parse(food), day.optional().parse(useBy))); }
export async function finishIngredientAction(food: string, finished: boolean) { return act((x) => s.finishIngredient(x, id.parse(food), on.parse(finished))); }
export async function removeIngredientAction(food: string) { return act((x) => s.removeIngredient(x, id.parse(food))); }
export async function restoreIngredientAction(item: unknown) { return act((x) => s.restoreIngredient(x, item)); }
export async function addNoteAction(text: string) { return act((x) => s.addIngredient(x, z.string().parse(text))); }
export async function removeNoteAction(text: string) { return act((x) => s.removeKitchenNote(x, z.string().parse(text))); }
export async function chooseStaplesAction(list: string[]) { return act((x) => s.chooseStaples(x, ids.parse(list))); }
export async function usedAction(input: unknown) { return act((x) => s.usedInCooking(x, input)); }
export async function undoUsedAction(input: unknown) { return act((x) => s.undoUsed(x, input)); }

export async function planDishAction(date: string, m: string, recipe: string, n: number, also: string[] = []) {
  return act((x) => s.planDish(x, { date: day.parse(date), meal: meal.parse(m), recipeId: id.parse(recipe), servings: servings.parse(n), also: z.array(id).max(10).parse(also) }));
}
export async function replacePlannedAction(dish: string, recipe: string) { return act((x) => s.replacePlanned(x, id.parse(dish), id.parse(recipe))); }
export async function movePlannedAction(dish: string, date: string, m: string) { return act((x) => s.movePlanned(x, id.parse(dish), day.parse(date), meal.parse(m))); }
export async function servePlannedAction(dish: string, n: number) { return act((x) => s.servePlanned(x, id.parse(dish), servings.parse(n))); }
export async function removePlannedAction(dish: string) { return act((x) => s.removePlanned(x, id.parse(dish))); }
export async function undoRemovePlannedAction(removal: unknown) { return act((x) => s.undoRemovePlanned(x, removal)); }
const nowMeal = z.enum(NOW_MEALS);
export async function planWeekAction(input: unknown) {
  return act((x) => s.planWeekFor(x, z.strictObject({ days: z.array(day).min(1).max(7), meals: z.array(nowMeal).min(1).max(4), servings }).parse(input)));
}
export async function tryOthersAction(week: string) { return act((x) => s.tryOtherDishes(x, day.parse(week))); }
export async function tryAnotherAction(dish: string) { return act((x) => s.tryAnotherDish(x, id.parse(dish))); }
export async function undoChangedAction(input: unknown) { return act((x) => s.undoChanged(x, input)); }
export async function keepPlannedAction(dish: string, keep: boolean) { return act((x) => s.keepPlanned(x, id.parse(dish), on.parse(keep))); }
export async function keepWeekAction(week: string) { return act((x) => s.keepWeek(x, day.parse(week))); }
export async function repeatWeekAction(week: string) { return act((x) => s.repeatPlannedWeek(x, day.parse(week))); }
export async function startedAheadAction(dish: string, yes: boolean) { return act((x) => s.startedAhead(x, id.parse(dish), on.parse(yes))); }
export async function undoPlannedAction(list: string[]) { return act((x) => s.undoPlanned(x, z.array(z.uuid()).max(300).parse(list))); }
export async function cookPlannedAction(dish: string, cooked: boolean) { return act((x) => s.cookPlanned(x, id.parse(dish), on.parse(cooked))); }

export async function tickAction(week: string, food: string, ticked: boolean) { return act((x) => s.tickItem(x, day.parse(week), id.parse(food), on.parse(ticked))); }
export async function tickOwnAction(week: string, item: string, ticked: boolean) { return act((x) => s.tickOwn(x, day.parse(week), id.parse(item), on.parse(ticked))); }
export async function saveOwnAction(week: string, item: string | undefined, input: unknown) { return act((x) => s.saveOwn(x, day.parse(week), id.optional().parse(item), input)); }
export async function removeOwnAction(week: string, item: string) { return act((x) => s.removeOwn(x, day.parse(week), id.parse(item))); }
export async function restoreOwnAction(week: string, item: { name: string; amount?: string | undefined; ticked: boolean }) { return act((x) => s.restoreOwn(x, day.parse(week), item)); }
export async function removeAddedAction(week: string, food: string) { return act((x) => s.removeAdded(x, day.parse(week), id.parse(food))); }
export async function restoreAddedAction(week: string, items: unknown) { return act((x) => s.restoreAdded(x, day.parse(week), items)); }
export async function addMissingAction(recipe: string, list: string[], n: number) { return act((x) => s.addMissing(x, id.parse(recipe), ids.parse(list), servings.parse(n))); }
export async function boughtAction(week: string) { return act((x) => s.boughtToKitchen(x, day.parse(week))); }

export async function settingsAction(input: unknown) {
  const p = z.strictObject({ servings: servings.optional(), extraMeals: z.array(z.enum(["snack", "dessert"])).max(2).optional() });
  return act((x) => { const v = p.parse(input); return s.changeSettings(x, { ...(v.servings ? { servings: v.servings } : {}), ...(v.extraMeals ? { extraMeals: v.extraMeals } : {}) }); });
}
export async function resetLearningAction() { return act((x) => s.resetLearning(x)); }
export async function feedbackAction(input: unknown) { return act((x) => s.sendFeedback(x, input, APP_VERSION)); }
