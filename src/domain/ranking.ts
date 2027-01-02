import { matchRecipe, type Match } from "./matching.ts";
import { estimateNutrition, nutritionTags } from "./nutrition.ts";
import { cuisineKey, cuisinePreference, type Catalogue, type Person } from "./person.ts";
import { RANKING as S } from "./ranking-settings.ts";
import type { Clock } from "./home.ts";
import { useSoon } from "./kitchen.ts";
import type { Recipe } from "./recipe.ts";
import { assess, mayAppear, type Surface } from "./safety.ts";
import { CUISINE_WORD, DIFFICULTIES, NUTRITION_LABEL, SPICE_NAME, SPICES } from "./vocabulary.ts";

export interface Signal { points: number; reason?: string; /** Said before anything else. */ first?: boolean }
export interface Ranked {
  recipe: Recipe;
  match: Match;
  /** For ordering only. Never shown to the person. */
  score: number;
  reason: string;
}

const DAY = 86_400_000;
export const isResting = (at: number | undefined, now: number) => at !== undefined && now - at < S.restDays * DAY;

/** When a dish was last eaten, as far as Fickle knows: cooked here, or "Already made this recently". */
const eatenAt = (p: Person, id: string): number | undefined => {
  const made = p.activity.notNowReason?.[id] === "already_made" ? p.activity.notNow[id] : undefined, cooked = p.activity.cooked[id];
  return made === undefined ? cooked : Math.max(made, cooked ?? 0);
};
/** REC-04 and FBK-06: eaten in the last week, or passed over. How long a pass lasts depends on the reason. */
export const restsAfterEating = (p: Person, id: string, now: number): boolean => isResting(eatenAt(p, id), now);
export const wasPassed = (p: Person, id: string, now: number): boolean => {
  const at = p.activity.notNow[id], days = S.restFor[p.activity.notNowReason?.[id] ?? ""] ?? S.restDays;
  // "Back tomorrow" means from midnight, not 24 hours later.
  return at !== undefined && (days === 1 && p.today?.midnight !== undefined ? at >= p.today.midnight : now - at < days * DAY);
};
export const isAsleep = (p: Person, id: string, now: number) => restsAfterEating(p, id, now) || wasPassed(p, id, now);

/** REC-10: adds what is true today, so every list of suggestions can use it. */
export function withToday(p: Person, clock: Clock): Person {
  const from = clock.now - S.lately.days * DAY, ids = new Set([...Object.keys(p.activity.cooked), ...Object.keys(p.activity.notNow)]);
  return { ...p, today: { midnight: clock.midnight ?? clock.now - clock.hour * 3_600_000, soon: useSoon(p.kitchen, clock.day).map((i) => i.ingredient), lately: [...ids].filter((id) => (eatenAt(p, id) ?? 0) > from) } };
}

/** For a meal on another day: food that has to be used soon counts only up to its date (KIT-17). */
export const personOn = (p: Person, date: string): Person => (p.today?.soon.length ? { ...p, today: { ...p.today, soon: p.today.soon.filter((id) => p.kitchen.items.some((i) => i.ingredient === id && i.useBy !== undefined && i.useBy >= date)) } } : p);

/** Safety, equipment, "Never recommend" and hidden cuisines (PRO-05). Every suggestion goes through here. */
export function suggestible(p: Person, c: Catalogue, surface: Surface): Recipe[] {
  const suggested = surface !== "discover" && surface !== "plan_search";
  return c.recipes.filter((r) =>
    mayAppear(assess(r, p.safety, c.ingredients), surface, p.activity.neverRecommend.includes(r.id))
    && !(suggested && cuisinePreference(r, p.tastes) === "hide"));
}

function similarPoints(r: Recipe, p: Person, c: Catalogue): number {
  let sum = 0;
  for (const other of c.recipes) {
    if (other.id === r.id) continue;
    if (cuisineKey(other) !== cuisineKey(r) && other.mainIngredient !== r.mainIngredient) continue;
    const rating = p.activity.ratings[other.id];
    if (rating) sum += S.similar[rating];
    if (p.activity.saved.includes(other.id) || p.activity.planned.includes(other.id)) sum += S.similar.savedOrPlanned;
  }
  return Math.max(-S.similar.limit, Math.min(S.similar.limit, sum));
}

export function signals(r: Recipe, m: Match, p: Person, c: Catalogue): Signal[] {
  const t = p.tastes;
  const out: Signal[] = [];
  const add = (points: number, reason?: string) => { if (points) out.push(reason ? { points, reason } : { points }); };

  if (m.have.length) add(S.kitchenMax * m.share, `Uses ${m.have.length} ingredient${m.have.length > 1 ? "s" : ""} you have`);

  const word = CUISINE_WORD[r.region && t.cuisines[r.region] ? r.region : r.cuisine];
  const pref = cuisinePreference(r, t);
  if (pref) add(S.cuisine[pref], pref === "like" ? `Because you like ${word} food` : `You wanted to explore ${word} food`);

  const uses = (id: string) => r.ingredients.some((l) => l.ingredient === id);
  const favourites = t.favourites.filter(uses);
  if (favourites.length) {
    add(Math.min(S.favouriteMax, favourites.length * S.favouriteEach),
      `Has ${c.ingredients.get(favourites[0]!)!.name.toLowerCase()}, one of your favourites`);
  }
  const lessOf = t.showLess.filter((id) => r.ingredients.some((l) => c.ingredients.get(l.ingredient)!.sources.has(id)));
  add(Math.max(S.showLessMin, lessOf.length * S.showLessEach));

  if (t.difficulty === r.difficulty) add(S.difficulty, { easy: "Easy to make", medium: "Your preferred difficulty", advanced: "A cooking challenge" }[r.difficulty]);
  if (t.style === r.style) add(S.style, r.style === "everyday" ? "Good for everyday cooking" : "Something adventurous");
  const heat = SPICES.indexOf(r.spice);
  if (t.spice) {
    const over = heat - SPICES.indexOf(t.spice);
    if (over > 0) add(over * S.spice.hotter);
    else if (over === 0 && r.dishType !== "dessert") add(S.spice.match, `${SPICE_NAME[r.spice]}, the way you like it`);
  }
  if (c.recipes.some((o) => o.id !== r.id && p.activity.tooSpicy.includes(o.id) && heat >= SPICES.indexOf(o.spice))) add(S.spice.tooSpicy);
  if (t.nutrition && nutritionTags(estimateNutrition(r, c.nutrition)).includes(t.nutrition)) add(S.nutrition, `${NUTRITION_LABEL[t.nutrition]} (estimate)`);

  const hard = c.recipes.filter((o) => o.id === r.id ? false : p.activity.notNowReason?.[o.id] === "too_difficult").map((o) => DIFFICULTIES.indexOf(o.difficulty));
  if (r.difficulty !== "easy" && hard.some((h) => DIFFICULTIES.indexOf(r.difficulty) >= h)) add(S.tooHard);

  const soon = p.today?.soon.filter((id) => r.ingredients.some((l) => l.role === "essential" && (l.ingredient === id || c.ingredients.get(id)?.varietyOf === l.ingredient))) ?? [];
  if (soon.length) out.push({ points: S.soon, reason: `Uses ${c.ingredients.get(soon[0]!)!.name.toLowerCase()} you need to use soon`, first: true });
  const lately = c.recipes.filter((o) => o.id !== r.id && p.today?.lately.includes(o.id));
  if (lately.length) add(Math.max(S.lately.limit, lately.reduce((n, o) => n + (o.mainIngredient === r.mainIngredient ? S.lately.main : 0) + (cuisineKey(o) === cuisineKey(r) ? S.lately.cuisine : 0), 0)));
  if (p.activity.saved.includes(r.id) && p.activity.cooked[r.id] === undefined) add(S.savedToTry, "You saved this to try");

  const rating = p.activity.ratings[r.id];
  if (rating) add(S.rating[rating], rating === "loved" ? "You loved this" : "You liked this");
  add(similarPoints(r, p, c), "Similar to dishes you enjoy");
  return out;
}

/** REC-06: the largest positive signal explains the suggestion. */
export function reasonFor(list: Signal[]): string {
  let best: Signal | undefined;
  for (const s of list) if (s.points > 0 && s.reason && (!best || Number(s.first ?? false) > Number(best.first ?? false) || (!best.first && s.points > best.points))) best = s;
  return best?.reason ?? "Fits your profile";
}

/** Highest score first, then REC-02: fewest missing, then shown least recently, then id. */
export function rank(recipes: readonly Recipe[], p: Person, c: Catalogue, adjust: (r: Recipe) => number = () => 0): Ranked[] {
  const seen = (r: Recipe) => p.activity.lastShown[r.id] ?? -Infinity;
  return recipes.map((recipe) => {
    const match = matchRecipe(recipe, p.kitchen, p.safety, c.ingredients);
    const s = signals(recipe, match, p, c);
    return { recipe, match, score: s.reduce((n, x) => n + x.points, 0) + adjust(recipe), reason: reasonFor(s) };
  }).sort((a, b) => b.score - a.score || a.match.missing.length - b.match.missing.length
    || (seen(a.recipe) === seen(b.recipe) ? 0 : seen(a.recipe) - seen(b.recipe))
    || (a.recipe.id < b.recipe.id ? -1 : 1));
}

/** K5: the three groups, each ordered by fewest missing, then score (KIT-11). */
export function kitchenResults(p: Person, c: Catalogue) {
  const ranked = rank(suggestible(p, c, "kitchen"), p, c);
  const group = (g: Match["group"]) => ranked.filter((x) => x.match.group === g)
    .sort((a, b) => a.match.missing.length - b.match.missing.length); // sort is stable, so score order is kept
  return { make_it_now: group("make_it_now"), almost_there: group("almost_there"), needs_shopping: group("needs_shopping") };
}
