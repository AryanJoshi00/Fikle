import type { Catalogue, Person } from "./person.ts";
import { rank, suggestible, type Ranked } from "./ranking.ts";
import type { Recipe } from "./recipe.ts";
import { ingredientBlocks } from "./safety.ts";
import { LEFTOVERS, type Leftover } from "./leftover-foods.ts";

export interface LeftoverFood {
  name: string;
  /** How long it keeps, and how to heat it. Never longer than the recipes themselves say. */
  keep: string;
  /** The same, in days. An older dish is never offered as a leftover. */
  days: number;
  /** Quick ways that need no recipe. `uses` is checked against the profile, like any ingredient. */
  ideas: { text: string; uses: string[] }[];
}
export const LEFTOVER_FOOD: Record<Leftover, LeftoverFood> = {
  cooked_rice: { name: "Plain cooked rice", days: 1, keep: "Chill it within 1 hour and use it within 1 day. Reheat once only, until steaming hot.", ideas: [{ text: "Mix cold rice into curd with a pinch of salt and a tadka of mustard seeds for curd rice.", uses: ["curd", "salt", "mustard-seeds", "neutral-oil"] }] },
  cooked_dal: { name: "Plain cooked dal", days: 3, keep: "Chill it within 2 hours and use it within 3 days. Boil it again before eating.", ideas: [{ text: "Knead thick dal into atta with salt and chilli powder, then roll out parathas.", uses: ["atta", "salt", "chilli-powder", "neutral-oil"] }] },
  cooked_chickpeas: { name: "Boiled chickpeas", days: 3, keep: "Chill them within 2 hours and use them within 3 days.", ideas: [{ text: "Toss with onion, tomato, lemon and chilli powder for a quick chaat.", uses: ["onion", "tomato", "lemon", "chilli-powder", "salt"] }] },
  cooked_beans: { name: "Boiled rajma or other beans", days: 3, keep: "Chill them within 2 hours and use them within 3 days.", ideas: [{ text: "Mash with cumin powder and lemon, and spread on toast.", uses: ["bread", "cumin-powder", "lemon", "salt"] }] },
  cooked_vegetables: { name: "Cooked vegetables or dry sabzi", days: 2, keep: "Chill them within 2 hours and use them within 2 days. Reheat until steaming hot.", ideas: [{ text: "Fill a sandwich with them and toast it until crisp and hot all through.", uses: ["bread", "butter"] }, { text: "Heat them well and roll them in a roti for a wrap.", uses: ["atta"] }] },
  boiled_potato: { name: "Boiled potatoes", days: 3, keep: "Chill them within 2 hours and use them within 3 days.", ideas: [{ text: "Cube them and fry with cumin seeds, green chilli and turmeric for jeera aloo.", uses: ["potato", "cumin-seeds", "green-chilli", "turmeric", "neutral-oil", "salt"] }] },
  flatbread: { name: "Roti or thepla", days: 1, keep: "Eat them the same day, or chill them and use them within 1 day. They also freeze well.", ideas: [{ text: "Tear them up and toss in a hot pan with onion, mustard seeds and green chilli for phodnichi poli.", uses: ["atta", "onion", "mustard-seeds", "green-chilli", "neutral-oil"] }, { text: "Roll one around a dry sabzi and crisp it on the tawa.", uses: ["atta", "neutral-oil"] }] },
  cooked_chicken: { name: "Cooked chicken", days: 2, keep: "Chill it within 2 hours and use it within 2 days. Reheat once only, until steaming hot in the middle.", ideas: [{ text: "Shred it, heat it well and roll it in a roti with sliced onion and lemon.", uses: ["chicken", "atta", "onion", "lemon"] }] },
};
/** What this food always is, so that nobody is offered a leftover they can't eat. */
const IS: Partial<Record<Leftover, string[]>> = { cooked_rice: ["rice"], cooked_chickpeas: ["chickpeas"], boiled_potato: ["potato"], flatbread: ["atta"], cooked_chicken: ["chicken"] };

const fine = (ids: readonly string[], p: Person, c: Catalogue) => ids.every((id) => ingredientBlocks(id, p.safety, c.ingredients).length === 0);
export const leftoversFor = (p: Person, c: Catalogue): Leftover[] => LEFTOVERS.filter((l) => fine(IS[l] ?? [], p, c));
export const ideasFor = (l: Leftover, p: Person, c: Catalogue): string[] => LEFTOVER_FOOD[l].ideas.filter((i) => fine(i.uses, p, c)).map((i) => i.text);

export interface LeftoverRecipe extends Ranked { uses: { food: Leftover; how: string }[] }
/** KIT-18: recipes that can start from what is left, those that use the most of it first. */
export function useLeftovers(have: readonly Leftover[], p: Person, c: Catalogue): LeftoverRecipe[] {
  const uses = (r: Recipe) => r.usesLeftover.filter((u) => have.includes(u.food));
  return rank(suggestible(p, c, "kitchen").filter((r) => uses(r).length), p, c).map((x) => ({ ...x, uses: uses(x.recipe) })).sort((a, b) => b.uses.length - a.uses.length);
}

/** In nearly every dish, or kept for weeks, so sharing them saves nothing. */
const EVERYDAY = new Set(["onion", "tomato", "garlic", "ginger", "green-chilli", "lemon", "potato", "coriander-leaves"]);
const SPOILS = new Set(["Vegetables", "Fresh herbs", "Fruit and coconut", "Dairy and eggs", "Meat, fish and seafood"]);
export interface Twice { recipe: Recipe; /** Cook extra of this now. */ extra?: { food: Leftover; how: string }; /** Fresh ingredients the two share. */ shares: string[] }
/** RCP-15, "Cook once, eat twice": what to make tomorrow out of today's cooking or shopping. */
export function cookTwice(r: Recipe, p: Person, c: Catalogue, limit = 4): Twice[] {
  const fresh = (x: Recipe) => new Set(x.ingredients.filter((l) => l.role === "essential" && !EVERYDAY.has(l.ingredient) && c.ingredients.get(l.ingredient)!.kind !== "staple" && SPOILS.has(c.ingredients.get(l.ingredient)!.category)).map((l) => l.ingredient));
  const mine = fresh(r);
  return rank(suggestible(p, c, "kitchen").filter((o) => o.id !== r.id), p, c).flatMap(({ recipe }): Twice[] => {
    const extra = recipe.usesLeftover.find((u) => r.leaves.includes(u.food)), shares = [...fresh(recipe)].filter((id) => mine.has(id));
    return extra || shares.length ? [{ recipe, shares, ...(extra ? { extra } : {}) }] : [];
  }).sort((a, b) => Number(Boolean(b.extra)) - Number(Boolean(a.extra)) || b.shares.length - a.shares.length).slice(0, limit);
}
