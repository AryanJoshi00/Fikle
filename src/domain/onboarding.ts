import * as z from "zod";
import type { IngredientList } from "./ingredients.ts";
import { settleFavourites, tastesSchema, type Tastes } from "./person.ts";
import { allergiesSchema, foodRef, readSafetyProfile, type FoodRef, type SafetyProfile } from "./profile.ts";
import {
  ALLERGEN_LABEL, CUISINE_KEYS, CUISINE_WORD, CUSTOM_GROUPS, DIFFICULTIES, EQUIPMENT, EQUIPMENT_NAME, NUTRITION_LABEL, NUTRITION_TAGS, SPICE_NAME, SPICES, STYLES, TRAIT_LABEL,
  type CuisineKey, type DietPattern,
} from "./vocabulary.ts";

/** Onboarding answers, O1 to O7 (PRD 5.3). The same steps are reused to edit a profile later (SET-01). */
export const STEPS = ["diet", "jain", "allergies", "never", "tastes", "cooking", "nutrition"] as const;
export type Step = (typeof STEPS)[number];
export const isStep = (s: string): s is Step => (STEPS as readonly string[]).includes(s);
/** Answers that decide what is blocked. They look different and need more care (ONB-03, SET-02). */
export const SAFETY_STEPS: readonly Step[] = ["diet", "jain", "allergies", "never"];
/** Steps someone may leave unanswered. */
export const OPTIONAL_STEPS: readonly Step[] = ["never", "tastes", "cooking", "nutrition"];

const ids = z.array(z.string().min(1)).max(300);
const cuisines = z.partialRecord(z.enum(CUISINE_KEYS), z.enum(["like", "explore", "show_less", "hide"]));

export const draftSchema = z.strictObject({
  diet: z.union([
    z.strictObject({ pattern: z.enum(["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian", "jain"]) }),
    z.strictObject({ pattern: z.literal("custom"), exclude: z.array(z.enum(CUSTOM_GROUPS)).min(1, "Choose at least one food to leave out") }),
  ]).optional(),
  jain: z.strictObject({ exclusions: z.array(foodRef).max(300) }).optional(),
  allergies: allergiesSchema.optional(),
  never: z.array(foodRef).max(300).optional(),
  tastes: z.strictObject({ favourites: ids, showLess: ids, cuisines }).optional(),
  cooking: z.strictObject({
    equipment: z.array(z.enum(EQUIPMENT)).nullable(), difficulty: z.enum(DIFFICULTIES).nullable(),
    // Left out in answers saved before this question existed.
    style: z.enum(STYLES).nullable(), spice: z.enum(SPICES).nullable().default(null), servings: z.int().min(1).max(12),
  }).optional(),
  nutrition: z.strictObject({ tag: z.enum(NUTRITION_TAGS).nullable() }).optional(),
});
export type Draft = z.infer<typeof draftSchema>;

const SKIPPED: Partial<Draft> = {
  never: [], tastes: { favourites: [], showLess: [], cuisines: {} },
  cooking: { equipment: null, difficulty: null, style: null, spice: null, servings: 2 }, nutrition: { tag: null },
};

/** The steps this person sees. The Jain step appears only for a Jain diet (ONB-02). */
export const stepsFor = (d: Draft): Step[] => STEPS.filter((s) => s !== "jain" || d.diet?.pattern === "jain");
/** Where to continue (ONB-01), or "review" when every step has been seen. */
export const nextStep = (d: Draft): Step | "review" => stepsFor(d).find((s) => d[s] === undefined) ?? "review";

const sameFood = (a: FoodRef, b: FoodRef) => JSON.stringify(a) === JSON.stringify(b);
export const uniqueFoods = (xs: FoodRef[]): FoodRef[] => xs.filter((x, i) => xs.findIndex((y) => sameFood(x, y)) === i);

/** The tastes step may also send dislikes set to "Never show". They become never-eat foods (PRO-04). */
const tastesInput = z.strictObject({ favourites: ids, showLess: ids, cuisines, neverShow: ids.default([]) });

/** Saves one answer. Throws if it is not valid. `undefined` means the step was skipped. */
export function answer(d: Draft, step: Step, input: unknown, list: IngredientList): Draft {
  if (input === undefined) {
    if (!OPTIONAL_STEPS.includes(step)) throw new Error("This question needs an answer.");
    return { ...d, [step]: d[step] ?? SKIPPED[step] };
  }
  let next: Draft;
  if (step === "tastes") {
    const { neverShow, ...tastes } = tastesInput.parse(input);
    const never = uniqueFoods([...(d.never ?? []), ...neverShow.map((ingredient) => ({ ingredient }))]);
    const showLess = tastes.showLess.filter((id) => !neverShow.includes(id));
    next = { ...d, tastes: { ...tastes, showLess }, ...(neverShow.length || d.never ? { never } : {}) };
  } else if (step === "cooking") {
    const c = draftSchema.shape.cooking.unwrap().parse(input);
    // Choosing no equipment means the question was not answered (PRO-06).
    next = { ...d, cooking: { ...c, equipment: c.equipment?.length ? c.equipment : null } };
  } else next = { ...d, [step]: draftSchema.shape[step].unwrap().parse(input) };
  const named = [
    ...(next.allergies?.answer === "some" ? next.allergies.ingredients : []), ...(next.tastes ? [...next.tastes.favourites, ...next.tastes.showLess] : []),
    ...[...(next.never ?? []), ...(next.jain?.exclusions ?? [])].flatMap((r) => ("ingredient" in r ? [r.ingredient] : [])),
  ];
  for (const id of named) if (!list.get(id)) throw new Error(`Unknown ingredient: ${id}`);
  return draftSchema.parse(next);
}

export interface Finished { safety: SafetyProfile; tastes: Tastes; /** PRO-09: favourites removed because the profile excludes them. */ clashes: string[] }

/** Turns the answers into a working profile. Refuses if a required answer is missing. */
export function finish(d: Draft, list: IngredientList, extraMeals: Tastes["extraMeals"] = []): Finished {
  const missing = stepsFor(d).find((s) => d[s] === undefined && !OPTIONAL_STEPS.includes(s));
  if (missing) throw new Error(`Not answered yet: ${missing}`);
  const cooking = d.cooking ?? SKIPPED.cooking!;
  const safety = readSafetyProfile({
    diet: d.diet!.pattern === "jain" ? { pattern: "jain", confirmed: true, exclusions: d.jain!.exclusions } : d.diet,
    allergies: d.allergies, neverEat: d.never ?? [], equipment: cooking.equipment,
  }, list);
  const { tastes, clashes } = settleFavourites(tastesSchema.parse({
    ...(d.tastes ?? SKIPPED.tastes), difficulty: cooking.difficulty, style: cooking.style, spice: cooking.spice, servings: cooking.servings, nutrition: d.nutrition?.tag ?? null, extraMeals,
  }), safety, list);
  return { safety, tastes, clashes };
}

/** The other way round, so that a finished profile can be edited with the same screens. */
export const toDraft = (s: SafetyProfile, t: Tastes): Draft => draftSchema.parse({
  diet: s.diet.pattern === "custom" ? { pattern: "custom", exclude: s.diet.exclude } : { pattern: s.diet.pattern },
  ...(s.diet.pattern === "jain" ? { jain: { exclusions: s.diet.exclusions } } : {}),
  allergies: s.allergies, never: s.neverEat, tastes: { favourites: t.favourites, showLess: t.showLess, cuisines: t.cuisines },
  cooking: { equipment: s.equipment, difficulty: t.difficulty, style: t.style, spice: t.spice, servings: t.servings }, nutrition: { tag: t.nutrition },
});

export const DIET_NAME: Record<DietPattern, string> = {
  vegetarian: "Vegetarian", eggetarian: "Eggetarian", vegan: "Vegan", pescatarian: "Pescatarian", non_vegetarian: "Non-vegetarian", jain: "Jain", custom: "Custom",
};
export const DIET_HINT: Record<DietPattern, string> = {
  vegetarian: "No meat, fish or egg", eggetarian: "Vegetarian, with egg", vegan: "No animal products", pescatarian: "Fish and seafood, no meat",
  non_vegetarian: "Everything", jain: "You choose the exact list next", custom: "Choose what to leave out",
};
export const foodName = (r: FoodRef, list: IngredientList): string => {
  const n = "trait" in r ? TRAIT_LABEL[r.trait] : list.get(r.ingredient)?.name ?? r.ingredient;
  return n[0]!.toUpperCase() + n.slice(1);
};

export interface SummaryPart { step: Step; title: string; safety: boolean; lines: string[] }
/** For the review screen and the profile page. Safety answers come first (ONB-04, SET-01). */
export function summarise(d: Draft, list: IngredientList): SummaryPart[] {
  const names = (xs: string[]) => xs.map((id) => list.get(id)?.name ?? id).join(", ");
  const byChoice = (c: string) => (Object.entries(d.tastes?.cuisines ?? {}) as [CuisineKey, string][]).filter(([, v]) => v === c).map(([k]) => CUISINE_WORD[k]).join(", ");
  const line = (label: string, value: string) => (value ? [`${label}: ${value}`] : []);
  const lines: Record<Step, string[]> = {
    diet: d.diet ? [DIET_NAME[d.diet.pattern], ...(d.diet.pattern === "custom" ? line("Leaves out", d.diet.exclude.map((t) => TRAIT_LABEL[t]).join(", ")) : [])] : [],
    jain: d.jain ? [d.jain.exclusions.map((r) => foodName(r, list)).join(", ") || "Nothing excluded"] : [],
    allergies: d.allergies ? [d.allergies.answer === "none" ? "No allergies" : [...d.allergies.allergens.map((a) => ALLERGEN_LABEL[a]), ...d.allergies.ingredients.map((id) => (list.get(id)?.name ?? id).toLowerCase())].join(", ")] : [],
    never: [(d.never ?? []).map((r) => foodName(r, list)).join(", ") || "None"],
    tastes: [...line("Favourites", names(d.tastes?.favourites ?? [])), ...line("Show less", names(d.tastes?.showLess ?? [])),
      ...line("Likes", byChoice("like")), ...line("Wants to explore", byChoice("explore")), ...line("Less of", byChoice("show_less")), ...line("Hidden cuisines", byChoice("hide"))],
    cooking: [
      ...line("Equipment", d.cooking?.equipment?.map((e) => EQUIPMENT_NAME[e]).join(", ") ?? "Not set"),
      ...line("Difficulty", d.cooking?.difficulty ? d.cooking.difficulty[0]!.toUpperCase() + d.cooking.difficulty.slice(1) : ""),
      ...line("Spice", d.cooking?.spice ? SPICE_NAME[d.cooking.spice] : ""),
      ...line("Style", d.cooking?.style ? { everyday: "Everyday", adventurous: "Adventurous" }[d.cooking.style] : ""), `Usually cooks for ${d.cooking?.servings ?? 2}`],
    nutrition: [d.nutrition?.tag ? NUTRITION_LABEL[d.nutrition.tag] : "No preference"],
  };
  const title: Record<Step, string> = {
    diet: "What you eat", jain: "Your Jain exclusions", allergies: "Allergies", never: "Foods you never eat", tastes: "Your tastes", cooking: "Your kitchen and cooking style", nutrition: "Nutrition preference",
  };
  return stepsFor(d).map((step) => ({ step, title: title[step], safety: SAFETY_STEPS.includes(step), lines: lines[step].length ? lines[step] : ["Nothing set"] }));
}
