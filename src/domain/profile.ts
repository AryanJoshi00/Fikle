import * as z from "zod";
import {
  ALLERGENS, CUSTOM_GROUPS, DIET_EXCLUSIONS, EQUIPMENT, TRAITS, type Trait,
} from "./vocabulary.ts";
import type { Ingredient, IngredientList } from "./ingredients.ts";

/** Something a person never eats: a whole food group or one ingredient. */
export const foodRef = z.union([
  z.strictObject({ trait: z.enum(TRAITS) }),
  z.strictObject({ ingredient: z.string().min(1) }),
]);
export type FoodRef = z.infer<typeof foodRef>;

const diet = z.discriminatedUnion("pattern", [
  z.strictObject({ pattern: z.enum(["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"]) }),
  /** JAN-04: only a confirmed list is accepted. */
  z.strictObject({ pattern: z.literal("jain"), confirmed: z.literal(true), exclusions: z.array(foodRef) }),
  z.strictObject({ pattern: z.literal("custom"), exclude: z.array(z.enum(CUSTOM_GROUPS)) }),
]);

/** O3 must be answered: either "none" or at least one allergy. */
const allergies = z.discriminatedUnion("answer", [
  z.strictObject({ answer: z.literal("none") }),
  z.strictObject({
    answer: z.literal("some"),
    allergens: z.array(z.enum(ALLERGENS)),
    ingredients: z.array(z.string().min(1)),
  }).refine((a) => a.allergens.length + a.ingredients.length > 0, "Choose at least one allergy"),
]);

export const safetyProfileSchema = z.strictObject({
  diet,
  allergies,
  /** O4, plus dislikes set to "Never show" (PRO-04). */
  neverEat: z.array(foodRef),
  /** null means the question was skipped (PRO-06). */
  equipment: z.array(z.enum(EQUIPMENT)).nullable(),
}).brand<"SafetyProfile">();
export type SafetyProfile = z.infer<typeof safetyProfileSchema>;

/**
 * The only way to obtain a SafetyProfile. Throws on anything missing, malformed or unrecognised,
 * so a damaged profile can never be read as "no restrictions" (SAF-06).
 */
export function readSafetyProfile(input: unknown, list: IngredientList): SafetyProfile {
  const profile = safetyProfileSchema.parse(input);
  const ids = [
    ...(profile.allergies.answer === "some" ? profile.allergies.ingredients : []),
    ...[...profile.neverEat, ...(profile.diet.pattern === "jain" ? profile.diet.exclusions : [])]
      .flatMap((r) => ("ingredient" in r ? [r.ingredient] : [])),
  ];
  for (const id of ids) if (!list.get(id)) throw new Error(`Profile refers to unknown ingredient: ${id}`);
  return profile;
}

export function dietExclusions(profile: SafetyProfile): FoodRef[] {
  const d = profile.diet;
  if (d.pattern === "jain") return d.exclusions;
  const traits: readonly Trait[] = d.pattern === "custom" ? d.exclude : DIET_EXCLUSIONS[d.pattern];
  return traits.map((trait) => ({ trait }));
}

export type AllergySearch =
  | { recognised: true; ingredient: Ingredient }
  | { recognised: false; message: string };

/** PRO-02: never pretend to protect someone from something we cannot check. */
export function searchAllergy(text: string, list: IngredientList): AllergySearch {
  const ingredient = list.findByName(text);
  return ingredient
    ? { recognised: true, ingredient }
    : { recognised: false, message: "We can't check recipes for this yet." };
}
