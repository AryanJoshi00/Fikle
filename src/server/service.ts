import { randomUUID } from "node:crypto";
import * as z from "zod";
import { startedKey } from "../domain/ahead.ts";
import { addDays, weekStart } from "../domain/dates.ts";
import type { Clock } from "../domain/home.ts";
import { amountSchema, kitchenItemSchema, KITCHEN_UNITS, removeItem, removeNote, restoreItem, setAmount, setFinished, setStaples, setUseBy, useUp, type KitchenAmount } from "../domain/kitchen.ts";
import { answer, finish, OPTIONAL_STEPS, SAFETY_STEPS, toDraft, type Draft, type Step } from "../domain/onboarding.ts";
import { addToKitchen, isAtHome, NOT_NOW_REASONS, type NotNowReason, type Catalogue, type Kitchen, type KitchenItem, type Rating, type Tastes } from "../domain/person.ts";
import { addDishes, keepDish, leftToCook, markCooked, moveDish, PlanError, profileChangeImpact, removeDish, repeatWeek, replaceDish, setServings, undoRemove, WEEKS_EITHER_SIDE, type Plan, type PlannedDish, type Removal } from "../domain/plan.ts";
import type { NowMeal } from "../domain/now.ts";
import { wasPassed, withToday } from "../domain/ranking.ts";
import type { Recipe } from "../domain/recipe.ts";
import { assess } from "../domain/safety.ts";
import { checkServings } from "../domain/servings.ts";
import {
  addExtras, buildShoppingList, carryOver, moveTickedToKitchen, ownItemInput, removeExtra, removeOwnItem, saveOwnItem, tick, tickOwnItem, type Extra, type ShoppingState,
} from "../domain/shopping.ts";
import { takeUsed, whatWasUsed, type UsedView } from "../domain/using.ts";
import type { Meal } from "../domain/vocabulary.ts";
import { fillWeek, slotsFor, tryAnother, tryOthers, type Changed } from "../domain/week.ts";
import { asAccount, type Db, type Query } from "./db.ts";
import { load, loadDraft, loadEarlierShopping, loadShopping, lock, record, saveDraft, saveFeedback, saveKitchen, savePlan, saveProfile, saveRecipeNote, saveShopping, saveStarted, type EventKind, type Loaded } from "./store.ts";

/** Every change a person can make. Screens call these through src/actions; nothing else writes data. */
export interface Ctx { db: Db; accountId: string; catalogue: Catalogue; clock: Clock }

/** A problem worth explaining to the person. Anything else is reported as a general error. */
export class UserError extends Error {}
export const CONSENT_VERSION = "2026-12-25";

const change = <T>(x: Ctx, work: (q: Query) => Promise<T>): Promise<T> => asAccount(x.db, x.accountId, async (q) => { await lock(q); return work(q); });
const changeLoaded = <T>(x: Ctx, work: (q: Query, d: Loaded) => Promise<T>): Promise<T> => change(x, async (q) => work(q, await load(q, x.catalogue)));

/** A recipe this person may open. Blocked ones are refused whatever the request says (SAF-01, SAF-03). */
function usable(x: Ctx, d: Loaded, id: string): Recipe {
  const r = x.catalogue.recipes.find((y) => y.id === id);
  if (!r || assess(r, d.person.safety, x.catalogue.ingredients).status === "blocked") throw new UserError("This recipe isn’t available for you.");
  return r;
}
const known = (x: Ctx, id: string) => { if (!x.catalogue.recipes.some((r) => r.id === id)) throw new UserError("We can’t find that recipe."); };

// ---- Consent, onboarding and profile ----
export const agree = (x: Ctx) => asAccount(x.db, x.accountId, (q) => q("update fickle.accounts set consent_version = $1, consent_at = now() where id = fickle.me()", [CONSENT_VERSION]));

const readAnswer = (d: Draft, step: Step, input: unknown, x: Ctx): Draft => {
  try { return answer(d, step, input, x.catalogue.ingredients); } catch (e) {
    throw new UserError(e instanceof z.ZodError ? e.issues[0]?.message ?? "Check your answer." : "Check your answer and try again.");
  }
};
export const answerStep = (x: Ctx, step: Step, input: unknown) => change(x, async (q) => {
  const d = readAnswer(await loadDraft(q), step, input, x);
  await saveDraft(q, d);
  return d;
});

export const finishOnboarding = (x: Ctx) => change(x, async (q) => {
  // The answer to a first tap can get lost on the way back. A second tap then simply carries on.
  if ((await q("select 1 from fickle.accounts where id = fickle.me() and onboarded_at is not null")).length) return [];
  const f = finish(await loadDraft(q), x.catalogue.ingredients);
  await saveProfile(q, f);
  await saveDraft(q, {});
  const [first] = await q("update fickle.accounts set onboarded_at = now() where id = fickle.me() and onboarded_at is null returning 1 as done");
  if (first) await record(q, "onboarded", { at: x.clock.now });
  return f.clashes;
});

export type EditResult = { saved: true; clashes: string[]; affected: number } | { saved: false; confirm: string };
/** SET-02: a safety change that affects saved or planned recipes waits for confirmation. */
export const editProfile = (x: Ctx, step: Step, input: unknown, confirmed: boolean) => changeLoaded<EditResult>(x, async (q, { person, plan }) => {
  const d = readAnswer(toDraft(person.safety, person.tastes), step, input === undefined && OPTIONAL_STEPS.includes(step) ? emptyAnswer[step] : input, x);
  let f;
  // Switching to Jain needs the exclusion list first, so the two are saved together.
  try { f = finish(d, x.catalogue.ingredients, person.tastes.extraMeals); } catch { throw new UserError("Confirm your Jain exclusions first."); }
  const impact = profileChangeImpact(person.safety, f.safety, person.activity.saved, plan, x.clock.day, x.catalogue);
  const affected = impact.savedRecipes.length + impact.plannedDishes.length;
  const safetyChanged = JSON.stringify([person.safety.diet, person.safety.allergies, person.safety.neverEat]) !== JSON.stringify([f.safety.diet, f.safety.allergies, f.safety.neverEat]);
  if ((SAFETY_STEPS.includes(step) || affected) && safetyChanged && !confirmed) return { saved: false, confirm: impact.message ?? "No saved or planned recipes are affected." };
  await saveProfile(q, f);
  return { saved: true, clashes: f.clashes, affected };
});
const emptyAnswer: Partial<Record<Step, unknown>> = {
  never: [], tastes: { favourites: [], showLess: [], cuisines: {} }, cooking: { equipment: null, difficulty: null, style: null, spice: null, servings: 2 }, nutrition: { tag: null },
};
/** Editing the diet to Jain opens O2 next; both answers are then saved in one go. */
export const editDietToJain = (x: Ctx, exclusions: unknown, confirmed: boolean) => changeLoaded<EditResult>(x, async (q, { person, plan }) => {
  const d = readAnswer(readAnswer(toDraft(person.safety, person.tastes), "diet", { pattern: "jain" }, x), "jain", { exclusions }, x);
  const f = finish(d, x.catalogue.ingredients, person.tastes.extraMeals);
  const impact = profileChangeImpact(person.safety, f.safety, person.activity.saved, plan, x.clock.day, x.catalogue);
  if (!confirmed) return { saved: false, confirm: impact.message ?? "No saved or planned recipes are affected." };
  await saveProfile(q, f);
  return { saved: true, clashes: f.clashes, affected: impact.savedRecipes.length + impact.plannedDishes.length };
});

export const changeSettings = (x: Ctx, s: Partial<Pick<Tastes, "servings" | "extraMeals">>) => changeLoaded(x, async (q, { person }) => {
  if (s.servings !== undefined) checkServings(s.servings);
  await saveProfile(q, { safety: person.safety, tastes: { ...person.tastes, ...s } });
});
/** SET-05: clears what Fickle learned. Keeps the profile, kitchen, saved recipes, plan and the person's own recipe notes. */
export const resetLearning = (x: Ctx) => change(x, async (q) => {
  await q("delete from fickle.recipe_feedback where account_id = fickle.me()");
  await q("delete from fickle.events where account_id = fickle.me() and kind in ('cooked', 'rated', 'hidden', 'shown', 'opened')");
  await q("update fickle.profiles set home_order = null where account_id = fickle.me()");
});

// ---- Recipes ----
export const saveRecipe = (x: Ctx, id: string, saved: boolean) => changeLoaded(x, async (q, d) => {
  if (!saved) { await q("delete from fickle.saved_recipes where account_id = fickle.me() and recipe_id = $1", [id]); return false; }
  usable(x, d, id);
  const added = await q("insert into fickle.saved_recipes (account_id, recipe_id, saved_at) values (fickle.me(), $1, to_timestamp($2::float8 / 1000)) on conflict do nothing returning 1 as done", [id, x.clock.now]);
  if (added.length) await record(q, "saved", { recipeId: id, at: x.clock.now });
  return added.length > 0;
});
/** CKB-02: undo keeps the recipe's old place in the list, even if it is unavailable now. */
export const unsaveRecipe = (x: Ctx, id: string) => change(x, async (q) => {
  const [row] = await q<{ at: number }>("delete from fickle.saved_recipes where account_id = fickle.me() and recipe_id = $1 returning (extract(epoch from saved_at) * 1000)::float8 as at", [id]);
  return row?.at;
});
export const restoreSaved = (x: Ctx, id: string, at: number) => change(x, async (q) => {
  known(x, id);
  await q("insert into fickle.saved_recipes (account_id, recipe_id, saved_at) values (fickle.me(), $1, to_timestamp($2::float8 / 1000)) on conflict do nothing", [id, Math.min(at, x.clock.now)]);
});

export const RATING_REASONS = ["too_spicy", "too_bland", "too_long", "too_difficult", "unclear_steps", "other"] as const;
export interface EarlierPass { at: number; reason: NotNowReason | null }
/** Returns what was said before, so that Undo can put it back. A plain swipe never wipes out a reason that still counts (FBK-06). */
export const notNow = (x: Ctx, id: string, reason?: NotNowReason) => changeLoaded(x, async (q, d): Promise<EarlierPass | null> => {
  known(x, id);
  const at = d.person.activity.notNow[id], why = d.person.activity.notNowReason?.[id];
  if (!(reason === "passed" && why !== "passed" && wasPassed(withToday(d.person, x.clock), id, x.clock.now))) await saveFeedback(q, id, { not_now_at: x.clock.now, not_now_reason: reason ?? null });
  await record(q, "hidden", { recipeId: id, at: x.clock.now });
  return at === undefined ? null : { at, reason: why ?? null };
});
export const undoNotNow = (x: Ctx, id: string, was?: EarlierPass | null) => change(x, (q) => saveFeedback(q, id, { not_now_at: was ? Math.min(was.at, x.clock.now) : null, not_now_reason: was?.reason ?? null }));
export const neverRecommend = (x: Ctx, id: string, on: boolean) => change(x, async (q) => {
  known(x, id);
  await saveFeedback(q, id, { never_recommend: on });
  if (on) await record(q, "hidden", { recipeId: id, at: x.clock.now });
});
export const rate = (x: Ctx, id: string, rating: Rating | null, reason?: (typeof RATING_REASONS)[number]) => changeLoaded(x, async (q, d) => {
  usable(x, d, id);
  await saveFeedback(q, id, { rating, rating_reason: rating ? reason ?? null : null });
  if (rating && d.person.activity.ratings[id] !== rating) await record(q, "rated", { recipeId: id, at: x.clock.now });
});

/** RCP-12: a private note. Returns the old one, so that Undo can put it back. A recipe that is blocked now can still lose its note. */
export const noteOnRecipe = (x: Ctx, id: string, text: string) => changeLoaded(x, async (q, d) => {
  const note = text.replace(/\r\n?/g, "\n").trim();
  if (note.length > 1000) throw new UserError("Use up to 1,000 characters.");
  if (note) usable(x, d, id); else known(x, id);
  await saveRecipeNote(q, id, note);
  return d.recipeNotes[id] ?? "";
});

/** `event` is for Undo. `used` is what the kitchen has of this recipe, and is only offered, never taken (KIT-16). */
export interface Cooked { event: string; used: UsedView }
/** FBK-04: cooking a dish that is planned for today also ticks it off in the plan, so the shopping list stops asking for it. */
export const cookedRecipe = (x: Ctx, id: string, servings: number) => changeLoaded<Cooked>(x, async (q, d) => {
  const r = usable(x, d, id), used = whatWasUsed(r, checkServings(servings), d.person.kitchen, x.catalogue.ingredients);
  const entry = d.plan.find((e) => e.recipeId === id && e.date === x.clock.day && !e.cooked);
  if (entry) await savePlan(q, d.plan, markCooked(d.plan, entry.id));
  return { event: await record(q, "cooked", { recipeId: id, at: x.clock.now, ...(entry ? { planEntry: entry.id } : {}) }), used };
});
export const undoCooked = (x: Ctx, eventId: string) => changeLoaded(x, async (q, d) => {
  const [e] = await q<{ plan_entry: string | null; recipe_id: string }>("delete from fickle.events where account_id = fickle.me() and kind = 'cooked' and id = $1::text::uuid returning plan_entry, recipe_id", [eventId]);
  // Only if the plan still holds the same recipe: the dish may have been replaced since.
  if (e?.plan_entry && d.plan.some((p) => p.id === e.plan_entry && p.recipeId === e.recipe_id)) await savePlan(q, d.plan, markCooked(d.plan, e.plan_entry, false));
});

// ---- Kitchen ----
const changeKitchen = <T>(x: Ctx, work: (k: Kitchen) => { kitchen: Kitchen; result: T }) => changeLoaded(x, async (q, d) => {
  const { kitchen, result } = work(d.person.kitchen);
  await saveKitchen(q, kitchen);
  return result;
});
export const addIngredient = (x: Ctx, name: string, amount?: KitchenAmount) => changeKitchen(x, (k) => {
  if (name.trim().length > 60) throw new UserError("Use up to 60 characters.");
  const r = addToKitchen(k, name, x.catalogue.ingredients, amount);
  if (r.result === "kept_as_note" && k.notes.length >= 100) throw new UserError("You already have 100 notes. Remove one first.");
  return { kitchen: r.kitchen, result: { result: r.result, ingredient: x.catalogue.ingredients.findByName(name)?.id } };
});
export const addManyToKitchen = (x: Ctx, ids: string[]) => changeKitchen(x, (k) => {
  let kitchen = k, added = 0;
  for (const id of ids) {
    if (!x.catalogue.ingredients.get(id)) continue;
    const r = addToKitchen(kitchen, id, x.catalogue.ingredients);
    kitchen = r.kitchen;
    if (r.result === "added") added++;
  }
  return { kitchen, result: added };
});
const inKitchen = (k: Kitchen, id: string): KitchenItem => {
  const item = k.items.find((i) => i.ingredient === id);
  if (!item) throw new UserError("That ingredient is no longer in your kitchen.");
  return item;
};
export const editIngredient = (x: Ctx, id: string, amount?: KitchenAmount) => changeKitchen(x, (k) => { inKitchen(k, id); return { kitchen: setAmount(k, id, amount), result: undefined }; });
/** KIT-17: a date the person read on the packet, or chose themself. */
export const dateIngredient = (x: Ctx, id: string, useBy?: string) => changeKitchen(x, (k) => {
  if (!isAtHome(inKitchen(k, id))) throw new UserError("That ingredient is finished.");
  if (useBy && (useBy < addDays(x.clock.day, -365) || useBy > addDays(x.clock.day, 3650))) throw new UserError("Check the date.");
  return { kitchen: setUseBy(k, id, useBy), result: undefined };
});
export const finishIngredient = (x: Ctx, id: string, finished: boolean) => changeKitchen(x, (k) => { inKitchen(k, id); return { kitchen: setFinished(k, id, finished), result: undefined }; });
export const removeIngredient = (x: Ctx, id: string) => changeKitchen(x, (k) => ({ result: inKitchen(k, id), kitchen: removeItem(k, id) }));
export const restoreIngredient = (x: Ctx, item: unknown) => changeKitchen(x, (k) => {
  const i = kitchenItemSchema.parse(item) as KitchenItem;
  if (!x.catalogue.ingredients.get(i.ingredient)) throw new UserError("We can’t find that ingredient.");
  if (i.quantity !== undefined) amountSchema.parse({ quantity: i.quantity, unit: i.unit });
  return { kitchen: restoreItem(k, i), result: undefined };
});
export const removeKitchenNote = (x: Ctx, note: string) => changeKitchen(x, (k) => ({ kitchen: removeNote(k, note), result: undefined }));
export const chooseStaples = (x: Ctx, ids: string[]) => changeLoaded(x, async (q, d) => {
  await saveKitchen(q, setStaples(d.person.kitchen, ids, x.catalogue.ingredients));
  await q("update fickle.kitchens set staples_seen = true, spices_seen = true where account_id = fickle.me()");
});
const usedInput = z.strictObject({
  recipe: z.string().max(80), servings: z.int().min(1).max(12),
  /** Each with the amount the person was shown. */
  amounts: z.array(z.strictObject({ ingredient: z.string(), quantity: z.number(), unit: z.enum(KITCHEN_UNITS) })).max(100),
  /** Something that ran out may be a listed item, a ticked staple or both. */
  finished: z.array(z.string()).max(300),
});
/** KIT-16 and FBK-02. Amounts are worked out again here. Returns what the kitchen held, so that Undo can put back exactly that. */
export const usedInCooking = (x: Ctx, input: unknown) => changeKitchen(x, (k) => {
  const u = usedInput.parse(input), r = x.catalogue.recipes.find((y) => y.id === u.recipe);
  if (!r) throw new UserError("We can’t find that recipe.");
  const kitchen = useUp(takeUsed(k, r, u.servings, u.amounts.filter((a) => !u.finished.includes(a.ingredient)), x.catalogue.ingredients), u.finished);
  const items = k.items.filter((i) => JSON.stringify(i) !== JSON.stringify(kitchen.items.find((n) => n.ingredient === i.ingredient)));
  return { kitchen, result: { items, staples: k.staples.filter((s) => !kitchen.staples.includes(s)) } };
});
const beforeCooking = z.strictObject({ items: z.array(kitchenItemSchema).max(300), staples: z.array(z.string()).max(300) });
export const undoUsed = (x: Ctx, input: unknown) => changeKitchen(x, (k) => {
  const was = beforeCooking.parse(input);
  // Only what is still in the kitchen: something removed since stays removed.
  const kitchen = (was.items as KitchenItem[]).filter((i) => k.items.some((n) => n.ingredient === i.ingredient)).reduce((n, i) => {
    if (i.quantity !== undefined) amountSchema.parse({ quantity: i.quantity, unit: i.unit });
    return { ...n, items: n.items.map((o) => (o.ingredient === i.ingredient ? i : o)) };
  }, k);
  return { kitchen: setStaples(kitchen, [...k.staples, ...was.staples], x.catalogue.ingredients), result: undefined };
});

// ---- Plan ----
const changePlan = <T>(x: Ctx, work: (plan: Plan, d: Loaded) => { plan: Plan; result: T }) => changeLoaded(x, async (q, d) => {
  try {
    const { plan, result } = work(d.plan, d);
    await savePlan(q, d.plan, plan);
    return result;
  } catch (e) { throw e instanceof PlanError ? new UserError(e.message) : e; }
});
const planContext = (x: Ctx, d: Loaded) => ({ today: x.clock.day, safety: d.person.safety, catalogue: x.catalogue });
/** `also`: other recipes for the same meal, added together with it or not at all (RCP-13). Returns the new dishes, so that Undo can take away exactly those. */
export const planDish = (x: Ctx, { recipeId, also = [], servings, ...where }: { date: string; meal: Meal; recipeId: string; servings?: number; also?: string[] }) => changeLoaded(x, async (q, d) => {
  const dishes = [...new Set([recipeId, ...also])].map((r) => ({ ...where, id: randomUUID() as string, recipeId: r, servings: servings ?? d.person.tastes.servings }));
  try { await savePlan(q, d.plan, addDishes(d.plan, dishes, planContext(x, d))); } catch (e) { throw e instanceof PlanError ? new UserError(e.message) : e; }
  for (const n of dishes) await record(q, "planned", { recipeId: n.recipeId, planEntry: n.id, at: x.clock.now });
  return dishes.map((n) => n.id);
});
export const movePlanned = (x: Ctx, id: string, date: string, meal: Meal) => changePlan(x, (p) => ({ plan: moveDish(p, id, date, meal, x.clock.day), result: undefined }));
export const replacePlanned = (x: Ctx, id: string, recipeId: string) => changePlan(x, (p, d) => ({ plan: replaceDish(p, id, recipeId, planContext(x, d)), result: undefined }));
export const servePlanned = (x: Ctx, id: string, servings: number) => changePlan(x, (p) => ({ plan: setServings(p, id, servings, x.clock.day), result: undefined }));
export const removePlanned = (x: Ctx, id: string): Promise<Removal & { started: boolean }> => changePlan(x, (p, d) => {
  const { plan, removed, index } = removeDish(p, id, x.clock.day);
  return { plan, result: { removed, index, started: d.started.has(startedKey(removed)) } };
});

const removalSchema = z.strictObject({
  removed: z.strictObject({ id: z.uuid(), date: z.iso.date(), meal: z.enum(["breakfast", "lunch", "dinner", "snack", "dessert"]), recipeId: z.string(), servings: z.int().min(1).max(12), cooked: z.boolean(), flexible: z.literal(true).optional() }),
  index: z.int().nonnegative(), started: z.boolean().default(false),
});
export const undoRemovePlanned = (x: Ctx, input: unknown) => changeLoaded(x, async (q, d) => {
  const r = removalSchema.parse(input);
  known(x, r.removed.recipeId);
  const { flexible, ...dish } = r.removed;
  try { await savePlan(q, d.plan, undoRemove(d.plan, { index: r.index, removed: { ...dish, ...(flexible ? { flexible } : {}) } }, x.clock.day)); } catch (e) { throw e instanceof PlanError ? new UserError(e.message) : e; }
  if (r.started) await saveStarted(q, r.removed.id, startedKey(r.removed));
});
const plannedSchema = z.strictObject({ ...removalSchema.shape.removed.shape, started: z.boolean().optional() });
const undoable = async (q: Query, x: Ctx, d: Loaded, c: Pick<Changed, "plan" | "added" | "removed" | "empty">) => {
  await savePlan(q, d.plan, c.plan);
  for (const e of c.added) await record(q, "planned", { recipeId: e.recipeId, planEntry: e.id, at: x.clock.now });
  return { added: c.added.map((e) => e.id), removed: c.removed.map((e) => (d.started.has(startedKey(e)) ? { ...e, started: true } : e)), empty: c.empty };
};
const planning = <T>(work: () => T): T => { try { return work(); } catch (e) { throw e instanceof PlanError ? new UserError(e.message) : e; } };
/** PLN-13: "Plan my week". Fills the empty meals asked for and leaves everything else alone. */
export const planWeekFor = (x: Ctx, { days, meals, servings }: { days: string[]; meals: NowMeal[]; servings: number }) => changeLoaded(x, async (q, d) => {
  const slots = slotsFor(days, meals, servings, x.clock);
  if (!slots.length) throw new UserError("Those meals have already passed. Choose another day.");
  const f = planning(() => fillWeek(d.plan, slots, withToday(d.person, x.clock), x.catalogue, x.clock, randomUUID));
  if (!f.added.length) throw new UserError(f.empty ? "We couldn’t find dishes that fit these meals. Try other days or meals." : "Those meals already have dishes. Choose other days or meals, or change a dish in your plan.");
  return undoable(q, x, d, { ...f, removed: [] });
});
/** PLN-14 */
export const tryOtherDishes = (x: Ctx, week: string) => changeLoaded(x, async (q, d) => {
  const c = planning(() => tryOthers(d.plan, week, withToday(d.person, x.clock), x.catalogue, x.clock, randomUUID));
  if (!c.added.length) throw new UserError("There’s nothing else to suggest for these meals right now.");
  return undoable(q, x, d, c);
});
/** PLN-15 */
export const tryAnotherDish = (x: Ctx, id: string) => changeLoaded(x, async (q, d) => {
  const c = planning(() => tryAnother(d.plan, id, withToday(d.person, x.clock), x.catalogue, x.clock, randomUUID));
  if (!c.added.length) throw new UserError("There’s nothing else to suggest for this meal. You can choose a dish yourself.");
  return { ...await undoable(q, x, d, c), name: x.catalogue.recipes.find((r) => r.id === c.added[0]!.recipeId)?.name ?? "another dish" };
});
const changedSchema = z.object({ added: z.array(z.uuid()).max(60), removed: z.array(plannedSchema).max(60) });
/** Puts back what PLN-14 or PLN-15 changed. A dish cooked or changed in the meantime is left as it is. */
export const undoChanged = (x: Ctx, input: unknown) => changeLoaded(x, async (q, d) => {
  const { added, removed } = changedSchema.parse(input); let plan: Plan = d.plan; const gone: string[] = [], soaking: PlannedDish[] = [];
  for (const [i, was] of removed.entries()) {
    known(x, was.recipeId);
    const now = plan.find((e) => e.id === added[i]);
    if (!now || now.cooked || now.date !== was.date || now.meal !== was.meal || plan.some((e) => e.id === was.id)) continue;
    const { flexible, started, ...dish } = was; if (started) soaking.push(dish);
    plan = plan.map((e) => (e === now ? { ...dish, ...(flexible ? { flexible } : {}) } : e)); gone.push(now.id);
  }
  await savePlan(q, d.plan, plan);
  for (const e of soaking) await saveStarted(q, e.id, startedKey(e));
  await q("delete from fickle.events where account_id = fickle.me() and kind = 'planned' and plan_entry = any($1::text[]::uuid[])", [gone]);
});
/** PLN-14: keeps one dish, or lets it change again. */
export const keepPlanned = (x: Ctx, id: string, keep: boolean) => changePlan(x, (p) => {
  if (!p.some((e) => e.id === id)) throw new UserError("That dish is no longer in your plan.");
  return { plan: keepDish(p, id, keep), result: undefined };
});
/** PLN-16: the plan is settled, so nothing in this week changes by itself any more. */
export const keepWeek = (x: Ctx, week: string) => changePlan(x, (p) => ({ plan: p.filter((e) => e.flexible && weekStart(e.date) === weekStart(week)).reduce((n, e) => keepDish(n, e.id), p), result: undefined }));
/** HOM-11: "I’ve started this". It belongs to this recipe on this day, so replacing or moving the dish brings the reminder back. */
export const startedAhead = (x: Ctx, id: string, on: boolean) => changeLoaded(x, async (q, d) => {
  const e = d.plan.find((p) => p.id === id);
  if (!e) throw new UserError("That dish is no longer in your plan.");
  // The same recipe twice in one day is one lot of soaking.
  for (const p of d.plan) if (startedKey(p) === startedKey(e)) await saveStarted(q, p.id, on ? startedKey(e) : null);
});
/** PLN-10. Returns the new dishes, so that Undo can take away exactly those. */
export const repeatPlannedWeek = (x: Ctx, week: string) => changeLoaded(x, async (q, d) => {
  try {
    const r = repeatWeek(d.plan, week, randomUUID, planContext(x, d));
    if (!r.added.length) throw new UserError("There’s nothing from last week to add.");
    await savePlan(q, d.plan, r.plan);
    for (const e of r.plan.filter((p) => r.added.includes(p.id))) await record(q, "planned", { recipeId: e.recipeId, planEntry: e.id, at: x.clock.now });
    return { added: r.added, leftOut: r.leftOut.length };
  } catch (e) { throw e instanceof PlanError ? new UserError(e.message) : e; }
});
/** For a repeated week and for a meal added together. Dishes that were cooked in the meantime stay. */
export const undoPlanned = (x: Ctx, ids: string[]) => changeLoaded(x, async (q, d) => {
  const gone = d.plan.filter((p) => ids.includes(p.id) && !p.cooked).map((p) => p.id);
  await savePlan(q, d.plan, d.plan.filter((p) => !gone.includes(p.id)));
  await q("delete from fickle.events where account_id = fickle.me() and kind = 'planned' and plan_entry = any($1::text[]::uuid[])", [gone]);
});
/** Marking a planned dish as cooked counts as cooking it, on the day it was planned for if that has passed. */
export const cookPlanned = (x: Ctx, id: string, cooked: boolean) => changeLoaded<Cooked | undefined>(x, async (q, d) => {
  const e = d.plan.find((p) => p.id === id);
  if (!e) throw new UserError("That dish is no longer in your plan.");
  if (e.cooked === cooked) return undefined;
  await savePlan(q, d.plan, markCooked(d.plan, id, cooked));
  if (cooked) {
    const r = x.catalogue.recipes.find((y) => y.id === e.recipeId);
    const used = r ? whatWasUsed(r, e.servings, d.person.kitchen, x.catalogue.ingredients) : { recipe: e.recipeId, servings: e.servings, amounts: [], finished: [] };
    return { used, event: await record(q, "cooked", { recipeId: e.recipeId, planEntry: id, at: e.date < x.clock.day ? Math.min(x.clock.now, Date.parse(`${e.date}T12:00:00Z`)) : x.clock.now }) };
  }
  await q("delete from fickle.events where account_id = fickle.me() and kind = 'cooked' and plan_entry = $1::text::uuid and recipe_id = $2", [id, e.recipeId]);
  return undefined;
});
/** PLN-12: the dishes of one meal that can be cooked now, in the order they were planned. */
export const mealToCook = (x: Pick<Ctx, "catalogue">, d: Loaded, date: string, meal: Meal) => leftToCook(d.plan, date, meal, d.person.safety, x.catalogue);

// ---- Shopping ----
/** Lists exist from this week to the last week that can be planned. */
export function shoppingWeek(x: Pick<Ctx, "clock">, week: string | undefined): string {
  const now = weekStart(x.clock.day);
  let start = now;
  try { if (week) start = weekStart(week); } catch { /* not a date */ }
  return start < now || start > addDays(now, 7 * WEEKS_EITHER_SIDE) ? now : start;
}
/** A list as it should be read. This week's also holds whatever was never bought in earlier weeks (SHP-13). `save` writes a change and settles those weeks, so nothing is ever on two lists. */
async function openShopping(q: Query, x: Ctx, week: string) {
  const current = await loadShopping(q, week), before = weekStart(week) === weekStart(x.clock.day) ? await loadEarlierShopping(q, week) : [];
  const { state, earlier } = carryOver(current, before.map((b) => b.state), x.catalogue.recipes);
  const save = async (next: ShoppingState) => {
    await saveShopping(q, week, next);
    for (const [i, b] of before.entries()) if (JSON.stringify(b.state) !== JSON.stringify(earlier[i])) await saveShopping(q, b.week, earlier[i]!);
  };
  return { state, save };
}
export async function shoppingList(q: Query, x: Ctx, d: Loaded, week: string) {
  const { state, save } = await openShopping(q, x, week);
  return { state, save, list: buildShoppingList({ week, today: x.clock.day, plan: d.plan, kitchen: d.person.kitchen, safety: d.person.safety, state, cooked: d.person.activity.cooked }, x.catalogue) };
}
/** What a recipe already has on this week's list, so nobody is asked to add it twice. */
export type OnList = (recipeName: string) => ReadonlySet<string>;
export async function onThisWeeksList(q: Query, x: Ctx, d: Loaded): Promise<OnList> {
  const { list } = await shoppingList(q, x, d, weekStart(x.clock.day)), items = [...list.main.flatMap((g) => g.items), ...list.pleaseCheck];
  return (name) => new Set(items.filter((i) => i.recipes.includes(name)).map((i) => i.ingredient));
}
const changeShopping = (x: Ctx, week: string, work: (s: ShoppingState, list: Awaited<ReturnType<typeof shoppingList>>["list"]) => ShoppingState) => changeLoaded(x, async (q, d) => {
  const w = shoppingWeek(x, week);
  const { state, save, list } = await shoppingList(q, x, d, w);
  await save(work(state, list));
});
export const tickItem = (x: Ctx, week: string, ingredient: string, on: boolean) => changeShopping(x, week, (s, l) => {
  try { return tick(s, l, ingredient, on); } catch { throw new UserError("That item is no longer on the list."); }
});
export const tickOwn = (x: Ctx, week: string, id: string, on: boolean) => changeShopping(x, week, (s) => tickOwnItem(s, id, on));
const checkOwnRoom = (s: ShoppingState) => { if (s.own.length >= 100) throw new UserError("This list already has 100 of your own items."); };
export const saveOwn = (x: Ctx, week: string, id: string | undefined, input: unknown) => changeShopping(x, week, (s) => {
  const parsed = ownItemInput.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0]!.message);
  const known = id !== undefined && s.own.some((o) => o.id === id);
  if (!known) checkOwnRoom(s);
  return saveOwnItem(s, known ? id : randomUUID(), parsed.data);
});
export const removeOwn = (x: Ctx, week: string, id: string) => changeShopping(x, week, (s) => removeOwnItem(s, id));
/** The screen sends the whole item back. Only these parts are kept. */
const restoredItem = z.object({ ...ownItemInput.shape, ticked: z.boolean() });
export const restoreOwn = (x: Ctx, week: string, input: unknown) => changeShopping(x, week, (s) => {
  const { ticked, ...item } = restoredItem.parse(input), id = randomUUID();
  checkOwnRoom(s);
  return tickOwnItem(saveOwnItem(s, id, item), id, ticked);
});
/** Returns what was taken off, so that Undo can put back exactly that. */
export const removeAdded = (x: Ctx, week: string, ingredient: string): Promise<Extra[]> => change(x, async (q) => {
  const { state, save } = await openShopping(q, x, shoppingWeek(x, week));
  await save(removeExtra(state, ingredient));
  return state.extras.filter((e) => e.ingredient === ingredient);
});
const removedExtras = z.array(z.strictObject({ recipeId: z.string(), ingredient: z.string(), servings: z.int().min(1).max(12), at: z.number().optional() })).max(100);
export const restoreAdded = (x: Ctx, week: string, input: unknown) => changeShopping(x, week, (s) => {
  const back = removedExtras.parse(input).filter((e) => x.catalogue.recipes.find((r) => r.id === e.recipeId)?.ingredients.some((l) => l.ingredient === e.ingredient));
  return { ...s, extras: [...s.extras.filter((e) => !back.some((b) => b.recipeId === e.recipeId && b.ingredient === e.ingredient)), ...back.map(({ at, ...e }) => ({ ...e, at: Math.min(at ?? 0, x.clock.now) }))] };
});
/** SHP-10: missing ingredients from a recipe join this week's list. */
export const addMissing = (x: Ctx, recipeId: string, ids: string[], servings: number) => changeLoaded(x, async (q, d) => {
  const r = usable(x, d, recipeId);
  checkServings(servings);
  const wanted = [...new Set(ids)].filter((id) => r.ingredients.some((l) => l.ingredient === id));
  const { state, save } = await openShopping(q, x, x.clock.day);
  await save(addExtras(state, recipeId, wanted, servings, x.clock.now));
  return wanted.length;
});
/** SHP-09 */
export const boughtToKitchen = (x: Ctx, week: string) => changeLoaded(x, async (q, d) => {
  const { state, save, list } = await shoppingList(q, x, d, shoppingWeek(x, week));
  const moved = moveTickedToKitchen(state, list, d.person.kitchen, x.clock.day);
  await saveKitchen(q, moved.kitchen);
  await save(moved.state);
});

// ---- Feedback to the team ----
export const feedbackInput = z.strictObject({
  type: z.enum(["problem", "idea", "recipe_issue", "other"]), message: z.string().trim().min(1, "Write a message first").max(4000, "Use up to 4,000 characters"),
  score: z.int().min(1).max(5).optional(), screen: z.string().max(200),
});
export const sendFeedback = (x: Ctx, input: unknown, appVersion: string) => asAccount(x.db, x.accountId, async (q) => {
  const p = feedbackInput.safeParse(input);
  if (!p.success) throw new UserError(p.error.issues[0]!.message);
  const f = p.data;
  await q("insert into fickle.tester_feedback (account_id, type, message, score, screen, app_version) values (fickle.me(), $1, $2, $3::int, $4, $5)", [f.type, f.message, f.score ?? null, f.screen, appVersion]);
  await record(q, "feedback_sent", { at: x.clock.now });
});
export const note = (x: Ctx, kind: EventKind, recipeId?: string) => asAccount(x.db, x.accountId, (q) => record(q, kind, { at: x.clock.now, ...(recipeId ? { recipeId } : {}) }));
