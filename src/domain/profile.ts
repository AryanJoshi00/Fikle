import * as z from "zod";
import {
  ALLERGENS, CUSTOM_GROUPS, DIET_EXCLUSIONS, EQUIPMENT, TRAITS, type Allergen, type Trait,
} from "./vocabulary.ts";
import { normalise, type Ingredient, type IngredientList } from "./ingredients.ts";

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
export const allergiesSchema = z.discriminatedUnion("answer", [
  z.strictObject({ answer: z.literal("none") }),
  z.strictObject({
    answer: z.literal("some"),
    allergens: z.array(z.enum(ALLERGENS)),
    ingredients: z.array(z.string().min(1)),
  }).refine((a) => a.allergens.length + a.ingredients.length > 0, "Choose at least one allergy"),
]);

export const safetyProfileSchema = z.strictObject({
  diet,
  allergies: allergiesSchema,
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

/** Everyday words for the allergy choices in PRO-01. A broad word selects every choice it could mean. */
const ALLERGY_WORDS: Record<string, readonly Allergen[]> = {
  milk: ["milk"], dairy: ["milk"], lactose: ["milk"], casein: ["milk"], whey: ["milk"], egg: ["egg"], albumen: ["egg"],
  fish: ["fish"], seafood: ["fish", "crustacean", "mollusc"], shellfish: ["crustacean", "mollusc"],
  crustacean: ["crustacean"], prawn: ["crustacean"], shrimp: ["crustacean"], crab: ["crustacean"], lobster: ["crustacean"],
  mollusc: ["mollusc"], mollusk: ["mollusc"], squid: ["mollusc"], mussel: ["mollusc"], clam: ["mollusc"], oyster: ["mollusc"],
  peanut: ["peanut"], groundnut: ["peanut"], nut: ["peanut", "tree_nut"], "tree nut": ["tree_nut"], "dry fruit": ["tree_nut"],
  hazelnut: ["tree_nut"], pecan: ["tree_nut"], macadamia: ["tree_nut"], "brazil nut": ["tree_nut"],
  wheat: ["wheat_gluten"], gluten: ["wheat_gluten"], "wheat gluten": ["wheat_gluten"], coeliac: ["wheat_gluten"], celiac: ["wheat_gluten"],
  barley: ["wheat_gluten"], rye: ["wheat_gluten"], soy: ["soy"], soya: ["soy"], sesame: ["sesame"], til: ["sesame"],
  mustard: ["mustard"], sulphite: ["sulphite"], sulfite: ["sulphite"], "sulphur dioxide": ["sulphite"],
};

/** The word as typed, then without a plural ending: "tomatoes", "tomato". */
const forms = (text: string): string[] => {
  const w = normalise(text);
  return [...new Set([w, ...(w.endsWith("ies") ? [`${w.slice(0, -3)}y`] : []), ...(w.endsWith("es") ? [w.slice(0, -2)] : []), ...(w.endsWith("s") ? [w.slice(0, -1)] : [])])].filter(Boolean);
};

/** The allergy choices an everyday word stands for, or none. */
export const allergensNamed = (text: string): readonly Allergen[] => {
  for (const f of forms(text)) if (Object.hasOwn(ALLERGY_WORDS, f)) return ALLERGY_WORDS[f]!;
  return [];
};

/** Finds an ingredient by name, whether typed as one or several. */
export function findFood(text: string, list: IngredientList): Ingredient | undefined {
  for (const f of forms(text)) {
    const hit = list.findByName(f) ?? list.findByName(`${f}s`) ?? list.findByName(`${f}es`);
    if (hit) return hit;
  }
  return undefined;
}

export type AllergySearch =
  /** Select these choices from the main allergy list. */
  | { recognised: true; allergens: readonly Allergen[] }
  | { recognised: true; ingredient: Ingredient }
  /** `related` lists ingredients with that word in their name, for the person to choose from. Nothing is saved. */
  | { recognised: false; message: string; related: Ingredient[] };

/** PRO-02: never pretend to protect someone from something we cannot check. */
export function searchAllergy(text: string, list: IngredientList): AllergySearch {
  const allergens = allergensNamed(text);
  if (allergens.length) return { recognised: true, allergens };
  const ingredient = findFood(text, list);
  if (ingredient) return { recognised: true, ingredient };
  const wanted = forms(text);
  const related = list.all().filter((i) => [i.name, ...i.aliases].some((n) => normalise(n).split(" ").some((w) => forms(w).some((x) => wanted.includes(x)))));
  return {
    recognised: false, related,
    message: related.length ? "Choose every one that applies." : "We can’t check recipes for this yet.",
  };
}
