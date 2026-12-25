import "server-only";
import { DIET_HINT, DIET_NAME, type Step } from "../domain/onboarding.ts";
import {
  ALLERGEN_LABEL, ALLERGENS, CUISINES, CUISINE_WORD, CUSTOM_GROUPS, DIET_PATTERNS, DIFFICULTIES, EQUIPMENT, EQUIPMENT_NAME, JAIN_OPTIONAL, JAIN_SUGGESTED, NUTRITION_LABEL, NUTRITION_TAGS, REGIONS, SPICE_NAME, SPICES,
  TRAIT_LABEL, type CuisineKey, type NutritionTag, type Trait,
} from "../domain/vocabulary.ts";
import type { QuestionLists } from "../ui/questions.tsx";
import type { Ctx } from "./service.ts";
import { foodOptions } from "./views.ts";

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const traits = (xs: readonly Trait[]) => xs.map((value) => ({ value, label: cap(TRAIT_LABEL[value]) }));
const cuisines = (xs: readonly string[]) => xs.map((value) => ({ value, label: CUISINE_WORD[value as CuisineKey] }));
/** PRD 12.3 */
const MEANING: Record<NutritionTag, string> = {
  high_protein: "At least 20 g a serving", high_fibre: "At least 8 g a serving", lower_calorie: "Up to 400 kcal a serving", lower_carbohydrate: "Up to 30 g a serving", balanced: "At least 15 g protein and 6 g fibre, up to 600 kcal",
};
const LISTS: Omit<QuestionLists, "foods"> = {
  diets: DIET_PATTERNS.map((value) => ({ value, label: DIET_NAME[value], hint: DIET_HINT[value] })),
  customGroups: traits(CUSTOM_GROUPS), jainSuggested: traits(JAIN_SUGGESTED), jainOptional: traits(JAIN_OPTIONAL),
  allergens: ALLERGENS.map((value) => ({ value, label: cap(ALLERGEN_LABEL[value]) })),
  neverGroups: traits(["beef", "pork", "onion", "garlic", "mushroom", "brinjal", "egg", "seafood", "alcohol"]),
  cuisines: [{ title: "Indian food", options: cuisines(["Indian", ...Object.keys(REGIONS)]).map((o, i) => (i ? o : { ...o, label: "All Indian food" })) }, { title: "International food", options: cuisines(Object.keys(CUISINES).filter((c) => c !== "Indian")) }],
  equipment: EQUIPMENT.map((value) => ({ value, label: EQUIPMENT_NAME[value] })),
  difficulties: DIFFICULTIES.map((value) => ({ value, label: cap(value) })), styles: [{ value: "everyday", label: "Everyday" }, { value: "adventurous", label: "Adventurous" }], spices: SPICES.map((value) => ({ value, label: SPICE_NAME[value] })),
  nutrition: NUTRITION_TAGS.map((value) => ({ value, label: NUTRITION_LABEL[value], hint: MEANING[value] })),
};
export const questionLists = (x: Ctx): QuestionLists => ({ ...LISTS, foods: foodOptions({ x }) });

export const QUESTION: Record<Step, { title: string; help?: string }> = {
  diet: { title: "What do you eat?" },
  jain: { title: "Your Jain exclusions", help: "Practice varies between people and families, so this list is yours. Nothing is a rule until you confirm it." },
  allergies: { title: "Any allergies?", help: "Include the allergies of anyone you usually cook for." },
  never: { title: "Foods you never eat", help: "We’ll hide every recipe that uses them, even as an optional ingredient." },
  tastes: { title: "What do you like?", help: "This changes the order of your suggestions. It doesn’t hide anything unless you choose Never show or Hide." },
  cooking: { title: "How do you cook?", help: "So that we suggest recipes you can make." },
  nutrition: { title: "Any nutrition preference?", help: "We’ll move matching recipes up. Values are estimates, not medical advice." },
};
