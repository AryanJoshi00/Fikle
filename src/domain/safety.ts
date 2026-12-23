import {
  ALLERGEN_LABEL, EQUIPMENT_LABEL, TRAIT_LABEL, type Allergen, type Equipment,
} from "./vocabulary.ts";
import type { Ingredient, IngredientList } from "./ingredients.ts";
import { dietExclusions, type FoodRef, type SafetyProfile } from "./profile.ts";
import type { Recipe, RecipeLine } from "./recipe.ts";

/** The one safety rule used by every screen (SAF-01). PRD section 6. */

export interface Block {
  kind: "allergy" | "diet" | "never_eat" | "incomplete_data";
  ingredient: string;
  /** Shown to the person on R2 (SAF-10). */
  message: string;
}

export interface Assessment {
  status: "blocked" | "needs_equipment" | "eligible";
  blocks: Block[];
  /** Equipment to mention, e.g. "Needs an oven". Also filled when the question was skipped. */
  missingEquipment: Equipment[];
}

export type Surface = "home" | "kitchen" | "surprise" | "plan_suggestions" | "discover" | "plan_search";


/** Names the ingredient responsible, unless that would only repeat the word. */
const from = (i: Ingredient, label: string) => (i.name.toLowerCase() === label ? "" : ` (${i.name})`);

function matches(ref: FoodRef, i: Ingredient): "certain" | "possible" | false {
  // One direction only: refusing paneer must not refuse milk, but refusing milk refuses paneer.
  if ("ingredient" in ref) return i.sources.has(ref.ingredient) ? "certain" : false;
  if (i.certainTraits.has(ref.trait)) return "certain";
  return i.allTraits.has(ref.trait) ? "possible" : false;
}

function allergenBlock(a: Allergen, i: Ingredient): Block | undefined {
  const status = i.allergens.get(a);
  const label = ALLERGEN_LABEL[a];
  if (status === "not_listed") return undefined;
  const message =
    status === "contains" ? `Contains ${label}${from(i, label)}. You listed ${label} as an allergy.`
      : status === "may_contain" ? `May contain ${label}${from(i, label)}. You listed ${label} as an allergy.`
        : `We can't confirm whether ${i.name} contains ${label}. You listed ${label} as an allergy.`;
  return { kind: "allergy", ingredient: i.id, message };
}

/** Checks one ingredient against every allergy, diet rule and never-eat food. */
export function ingredientBlocks(id: string, profile: SafetyProfile, list: IngredientList): Block[] {
  const i = list.get(id);
  if (!i) return [{ kind: "incomplete_data", ingredient: id, message: "This recipe's ingredient information is incomplete." }];
  const out: Block[] = [];
  if (profile.allergies.answer === "some") {
    for (const a of profile.allergies.allergens) {
      const b = allergenBlock(a, i);
      if (b) out.push(b);
    }
    for (const allergyId of profile.allergies.ingredients) {
      const allergy = list.get(allergyId);
      // Allergies match in both directions: besan is blocked for chickpeas, and chickpeas for besan.
      const shared = !allergy || [...i.sources].some((s) => allergy.sources.has(s));
      // A cashew allergy also blocks anything that may contain unnamed tree nuts.
      const vague = allergy && [...allergy.allergens].some(([a, s]) =>
        s === "contains" && (i.allergens.get(a) === "may_contain" || i.allergens.get(a) === "unknown"));
      if (shared || vague) {
        const name = (allergy?.name ?? allergyId).toLowerCase();
        out.push({ kind: "allergy", ingredient: i.id, message: `${shared ? "Contains" : "May contain"} ${name} or a related ingredient${from(i, name)}. You listed ${name} as an allergy.` });
      }
    }
  }
  const check = (refs: FoodRef[], kind: "diet" | "never_eat", because: string) => {
    for (const ref of refs) {
      const m = matches(ref, i);
      if (!m) continue;
      const label = "trait" in ref ? TRAIT_LABEL[ref.trait] : (list.get(ref.ingredient)?.name ?? ref.ingredient).toLowerCase();
      out.push({ kind, ingredient: i.id, message: `${m === "certain" ? "Contains" : "May contain"} ${label}${from(i, label)}. ${because}` });
    }
  };
  check(dietExclusions(profile), "diet", "Your diet settings exclude it.");
  check(profile.neverEat, "never_eat", "It's in your never-eat list.");
  return out;
}

/** Every ingredient counts, including optional ones and garnishes (PRD 6.1, check 1). */
export function assess(recipe: Recipe, profile: SafetyProfile, list: IngredientList): Assessment {
  const seen = new Set<string>();
  const blocks = [...new Set(recipe.ingredients.map((l) => l.ingredient))]
    .flatMap((id) => ingredientBlocks(id, profile, list))
    .filter((b) => !seen.has(b.message) && seen.add(b.message));

  const owned = new Set<Equipment>(profile.equipment ?? ["stove"]);
  const missingEquipment = recipe.equipment
    .filter((e) => !owned.has(e.needs)
      && !(e.alternative?.verified && e.alternative.needs.every((x) => owned.has(x))))
    .map((e) => e.needs);

  const status = blocks.length ? "blocked"
    // PRO-06: if equipment was skipped, keep the recipe and only add the "Needs…" note.
    : missingEquipment.length && profile.equipment !== null ? "needs_equipment" : "eligible";
  return { status, blocks, missingEquipment };
}

/** Where a recipe may be listed. Blocked recipes are never listed anywhere (SAF-02). */
export function mayAppear(a: Assessment, surface: Surface, neverRecommend = false): boolean {
  if (a.status === "blocked") return false;
  if (surface === "discover" || surface === "plan_search") return true;
  return a.status === "eligible" && !neverRecommend;
}

export function equipmentNote(a: Assessment): string | undefined {
  return a.missingEquipment.length
    ? `Needs ${a.missingEquipment.map((e) => EQUIPMENT_LABEL[e]).join(" and ")}` : undefined;
}

/** SAF-05: a conflicting substitute is never shown. */
export function allowedSubstitutes(line: RecipeLine, profile: SafetyProfile, list: IngredientList): RecipeLine["substitutes"] {
  return line.substitutes.filter((s) => ingredientBlocks(s.ingredient, profile, list).length === 0);
}

/** VID-02: hide videos that conflict; label the other differences. */
export function allowedVideos(recipe: Recipe, profile: SafetyProfile, list: IngredientList) {
  return recipe.videos
    .filter((v) => v.alsoUses.every((id) => ingredientBlocks(id, profile, list).length === 0))
    .map((v) => ({
      ...v,
      note: v.alsoUses.length ? `Video also uses ${v.alsoUses.map((id) => list.get(id)!.name.toLowerCase()).join(", ")}` : undefined,
    }));
}

/** Recipe page notice for anyone with a recorded allergy (SAF-08, SAF-09). */
export function allergyNotice(profile: SafetyProfile): string | undefined {
  return profile.allergies.answer === "some"
    ? "Based on this recipe's listed ingredients. Always check product labels and your kitchen for cross-contact."
    : undefined;
}
