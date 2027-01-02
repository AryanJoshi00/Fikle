import { normalise, type Ingredient } from "./ingredients.ts";
import { estimateNutrition, nutritionTags } from "./nutrition.ts";
import { type Catalogue, type Person } from "./person.ts";
import { allergensNamed, findFood } from "./profile.ts";
import { rank, type Ranked } from "./ranking.ts";
import type { Recipe } from "./recipe.ts";
import { assess, equipmentNote, mayAppear, mayInvolve } from "./safety.ts";
import { fitsTime } from "./timing.ts";
import {
  CUISINE_KEYS, CUISINE_WORD, DIET_EXCLUSIONS, JAIN_SUGGESTED, type CuisineKey, type Difficulty, type DietPattern,
  type Equipment, type Meal, type Mood, type NutritionTag, type Spice, type Time, type Trait,
} from "./vocabulary.ts";

export type DietFilter = Exclude<DietPattern, "custom">;
export interface Filters {
  diet?: DietFilter[]; meal?: Meal[]; cuisine?: CuisineKey[]; difficulty?: Difficulty[];
  equipment?: Equipment[]; spice?: Spice[]; nutrition?: NutritionTag[]; mood?: Mood[]; time?: Time[];
}

/** DIS-13. Spicy and sweet are worked out, so they can never disagree with the recipe. */
export const moodsOf = (r: Recipe): Mood[] => [...r.moods, ...(r.spice === "medium" || r.spice === "hot" ? ["spicy" as const] : []), ...(r.dishType === "dessert" ? ["sweet" as const] : [])];

const FLESH: readonly Trait[] = ["meat", "poultry", "fish", "seafood"];

/** Worked out from the ingredients, never typed in by hand (PRD 12.2). */
export function fitsDiet(r: Recipe, diet: DietFilter, c: Catalogue): boolean {
  const has = (traits: readonly Trait[]) => r.ingredients.some((l) => traits.some((t) => c.ingredients.get(l.ingredient)!.allTraits.has(t)));
  // As a filter, "Non-vegetarian" means dishes with meat, fish or seafood.
  if (diet === "non_vegetarian") return has(FLESH);
  return !has(diet === "jain" ? JAIN_SUGGESTED : DIET_EXCLUSIONS[diet]);
}

/** DIS-04: any choice within a group, every group together. An empty group means no filter. */
export function passesFilters(r: Recipe, f: Filters, c: Catalogue): boolean {
  const any = <T>(chosen: T[] | undefined, test: (x: T) => boolean) => !chosen?.length || chosen.some(test);
  return any(f.diet, (d) => fitsDiet(r, d, c))
    && any(f.meal, (m) => r.meals.includes(m))
    && any(f.cuisine, (k) => k === r.region || k === r.cuisine)
    && any(f.difficulty, (d) => d === r.difficulty)
    && any(f.spice, (s) => s === r.spice)
    && any(f.equipment, (e) => r.equipment.some((x) => x.needs === e))
    && any(f.mood, (m) => moodsOf(r).includes(m))
    && any(f.time, (t) => fitsTime(r, t))
    && any(f.nutrition, (t) => nutritionTags(estimateNutrition(r, c.nutrition)).includes(t));
}

export const activeFilters = (f: Filters): number => Object.values(f).reduce((n, g) => n + (g?.length ?? 0), 0);

const FILLER = new Set(["recipe", "recipes", "with", "and", "the", "for", "a", "of", "in", "dish", "dishes"]);
const stem = (w: string) => (w.length > 4 && w.endsWith("oes") ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const wordsOf = (s: string) => normalise(s).split(" ").filter(Boolean).map(stem);

/** Number of single-letter slips between two words, counting a swapped pair as one. */
export function slips(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  }
  return d[a.length]![b.length]!;
}

/** Every word someone could use to find this recipe (DIS-01). */
function searchWords(r: Recipe, c: Catalogue): Set<string> {
  return new Set([
    r.name, ...r.otherNames, r.cuisine, CUISINE_WORD[r.cuisine], ...(r.region ? [r.region, CUISINE_WORD[r.region]] : []),
    ...r.ingredients.flatMap((l) => { const i = c.ingredients.get(l.ingredient)!; return [i.name, ...i.aliases.map((a) => ownWords(a, i, c))]; }),
  ].flatMap(wordsOf));
}
/** Tofu is also called "soya paneer" and "bean curd", but it is not what someone searching for paneer or curd wants. */
const ownWords = (alias: string, i: Ingredient, c: Catalogue): string => {
  const words = normalise(alias).split(" ");
  return words.length < 2 ? alias : words.filter((w) => { const other = c.ingredients.findByName(w); return !other || other.id === i.id || i.sources.has(other.id) || other.id === i.varietyOf; }).join(" ");
};

const JOINERS = new Set(["or", "and", "nor", "any"]);

/** DIS-11: splits "paneer without onion or garlic" and "gluten free pasta" into what is wanted and what is not. */
export function splitQuery(query: string, c: Catalogue): { wanted: string; unwanted: string[] } {
  const words = normalise(query).split(" ").filter(Boolean);
  const wanted: string[] = [], unwanted: string[] = [];
  // The longest known food starting here, so "no soy sauce" is one food and "no onion paneer" is not.
  const known = (i: number, n: number) => {
    const text = words.slice(i, i + n).join(" ");
    return i + n <= words.length && (allergensNamed(text).length > 0 || findFood(text, c.ingredients) !== undefined);
  };
  const foodAt = (i: number): number => [3, 2].find((n) => known(i, n)) ?? 1;
  for (let i = 0; i < words.length;) {
    if (words[i] === "no" || words[i] === "without") {
      i++;
      for (let first = true; i < words.length; first = false) {
        let at = i;
        while (JOINERS.has(words[at]!)) at++;
        if ((!first && at === i) || at >= words.length || words[at] === "no" || words[at] === "without") { i = at; break; }
        const n = foodAt(at);
        unwanted.push(words.slice(at, at + n).join(" "));
        i = at + n;
        // "No onion garlic" is the usual way of saying neither.
        const pair = words[at] === "onion" ? "garlic" : words[at] === "garlic" ? "onion" : undefined;
        if (n === 1 && pair && words[i] === pair) { unwanted.push(pair); i++; }
      }
      continue;
    }
    const free = [3, 2].find((n) => words[i + n] === "free" && known(i, n)) ?? (words[i + 1] === "free" ? 1 : 0);
    if (free) { unwanted.push(words.slice(i, i + free).join(" ")); i += free + 1; } else wanted.push(words[i++]!);
  }
  return { wanted: wanted.join(" "), unwanted };
}

/** Tests an ingredient for an unwanted food, or undefined if we do not know that food. */
function involves(food: string, c: Catalogue): ((i: Ingredient) => boolean) | undefined {
  const allergens = allergensNamed(food);
  if (allergens.length) return (i) => allergens.some((a) => i.allergens.get(a) !== "not_listed");
  const known = findFood(food, c.ingredients);
  if (known) return (i) => mayInvolve(known.id, i);
  const words = wordsOf(food);
  const named = (i: Ingredient) => [i.name, ...i.aliases].some((n) => { const has = wordsOf(n); return words.every((w) => has.includes(w)); });
  return c.ingredients.all().some(named) ? named : undefined;
}

/**
 * Recipes containing every word searched for. For each word, whole-word matches win over
 * beginnings, and beginnings win over spelling mistakes, so "egg" does not bring up eggplant.
 */
export function textMatches(query: string, c: Catalogue): Set<string> {
  const index = c.recipes.map((r) => ({ id: r.id, words: searchWords(r, c) }));
  let found = new Set(index.map((x) => x.id));
  const { wanted, unwanted } = splitQuery(query, c);
  if (query.trim() && !normalise(query)) return new Set(); // only symbols
  for (const food of unwanted) {
    const test = involves(food, c);
    if (!test) return new Set(); // never show results as though an unknown food had been left out
    const without = c.recipes.filter((r) => !r.ingredients.some((l) => test(c.ingredients.get(l.ingredient)!)));
    found = new Set(without.map((r) => r.id).filter((id) => found.has(id)));
  }
  // The full name of an ingredient finds exactly that ingredient, even when its words mean something else.
  const words = wordsOf(wanted).filter((w) => !FILLER.has(w));
  const whole = words.length > 1 ? c.ingredients.findByName(wanted) : undefined;
  const phrase = words.join(" ");
  const named = whole ? c.recipes.filter((r) => found.has(r.id) && (r.ingredients.some((l) => l.ingredient === whole.id)
    || [r.name, ...r.otherNames].some((n) => wordsOf(n).join(" ").includes(phrase)))) : [];
  if (named.length) return new Set(named.map((r) => r.id));
  for (const q of words) {
    const allowed = q.length >= 8 ? 2 : q.length >= 4 ? 1 : 0;
    const tests: ((w: string) => boolean)[] = [
      (w) => w === q, (w) => w.startsWith(q),
      (w) => allowed > 0 && w[0] === q[0] && Math.abs(w.length - q.length) <= allowed && slips(q, w) <= allowed,
    ];
    let hits = new Set<string>();
    for (const t of tests) {
      hits = new Set(index.filter((x) => [...x.words].some(t)).map((x) => x.id));
      if (hits.size) break;
    }
    found = new Set([...found].filter((id) => hits.has(id)));
  }
  return found;
}

export interface SearchResult {
  results: (Ranked & { note?: string })[];
  /** SAF-07: how many were held back. Never which ones. */
  hiddenMessage?: string;
  /** DIS-08 */
  nothingFound?: { cause: "search" | "filters" | "profile"; message: string; action: string };
}

export function search(p: Person, c: Catalogue, query = "", filters: Filters = {}, sort: "recommended" | "a_to_z" = "recommended"): SearchResult {
  const text = textMatches(query, c);
  const status = new Map(c.recipes.map((r) => [r.id, assess(r, p.safety, c.ingredients)]));
  const visible = (r: Recipe) => mayAppear(status.get(r.id)!, "discover");
  const byText = c.recipes.filter((r) => text.has(r.id));
  const matching = byText.filter((r) => passesFilters(r, filters, c));
  const results = rank(matching.filter(visible), p, c).map((x) => {
    const note = p.activity.neverRecommend.includes(x.recipe.id) ? "Hidden by you" : equipmentNote(status.get(x.recipe.id)!);
    return note ? { ...x, note } : x;
  });
  // DIS-12: someone typing "lemon rice" wants that dish before others that use lemon and rice.
  const words = wordsOf(splitQuery(query, c).wanted).filter((w) => !FILLER.has(w));
  const named = (r: Recipe) => words.length > 0 && [r.name, ...r.otherNames].some((n) => { const has = wordsOf(n); return words.every((w) => has.includes(w)); });
  if (words.length) results.sort((a, b) => Number(named(b.recipe)) - Number(named(a.recipe)));
  if (sort === "a_to_z") results.sort((a, b) => a.recipe.name.localeCompare(b.recipe.name, "en"));

  const out: SearchResult = { results };
  const held = matching.length - results.length;
  if (held) out.hiddenMessage = `${held} recipe${held > 1 ? "s" : ""} hidden because of your profile`;
  if (!results.length) {
    out.nothingFound = !c.recipes.length
      ? { cause: "search", message: "No recipes have been published yet.", action: "Go back" }
      : !byText.length
      ? { cause: "search", message: `No recipes match “${query.trim()}”.`, action: "Clear search" }
      : !matching.length && byText.some(visible)
        ? { cause: "filters", message: "No recipes match these filters.", action: "Clear all filters" }
        : { cause: "profile", message: "Matching recipes don’t fit your profile.", action: "Browse recipes that fit" };
  }
  return out;
}

/** D2: suggestions while typing. Blocked recipes are never named. */
export function suggest(p: Person, c: Catalogue, typed: string, limit = 5) {
  const q = normalise(typed);
  if (!q) return { recipes: [], ingredients: [], cuisines: [] };
  const starts = (s: string) => { const n = normalise(s); return n.startsWith(q) || n.includes(` ${q}`); };
  return {
    recipes: c.recipes.filter((r) => [r.name, ...r.otherNames].some(starts) && mayAppear(assess(r, p.safety, c.ingredients), "discover"))
      .slice(0, limit).map((r) => ({ id: r.id, name: r.name })),
    ingredients: c.ingredients.all().flatMap((i) => {
      if (starts(i.name)) return [{ id: i.id, name: i.name }];
      const other = i.aliases.find(starts);
      return other ? [{ id: i.id, name: i.name, matched: other }] : [];
    }).slice(0, limit),
    cuisines: CUISINE_KEYS.filter((k) => starts(k) || starts(CUISINE_WORD[k])).slice(0, limit),
  };
}
