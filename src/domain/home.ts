import { cuisineKey, cuisinePreference, type Catalogue, type Person } from "./person.ts";
import { isAsleep, rank, restsAfterEating, suggestible, wasPassed, type Ranked } from "./ranking.ts";
import { RANKING as S } from "./ranking-settings.ts";
import { needsAhead } from "./timing.ts";
import type { Meal } from "./vocabulary.ts";

/** The person's local clock. `day` is their local date, e.g. "2026-12-24". */
export interface Clock { now: number; day: string; hour: number; /** When this day began, where the person is. */ midnight?: number }
/** Stored so the order stays the same all day (HOM-06). */
export interface DayOrder { day: string; settings: string; order: string[] }
export interface Collection { id: "kitchen" | "easy" | "indian" | "new" | "all"; title: string; recipes: Ranked[] }
export interface Home { lead: Ranked | null; collections: Collection[]; suggestReviewingPreferences: boolean; dayOrder: DayOrder }

export const mealForHour = (h: number): Meal => (h < 11 ? "breakfast" : h < 16 ? "lunch" : "dinner");

/** HOM-02: what can be the main thing on the plate. A roti or a raita alone is not an idea for dinner. */
export const CENTRE: Partial<Record<Meal, readonly string[]>> = { breakfast: ["breakfast", "bread_or_rice", "main"], lunch: ["main", "breakfast"], dinner: ["main", "breakfast"] };
const bestFor = (meal: Meal, xs: readonly Ranked[]): Ranked | undefined => {
  const fits = xs.filter((x) => x.recipe.meals.includes(meal)), centre = fits.filter((x) => CENTRE[meal]?.includes(x.recipe.dishType));
  // An idea for now should not need soaking since this morning.
  return centre.find((x) => !needsAhead(x.recipe)) ?? centre[0] ?? fits[0] ?? xs[0];
};

/** Changing the profile, or hiding something, refreshes the order at once. */
const settingsKey = (p: Person) => JSON.stringify([p.safety, p.tastes, [...p.activity.neverRecommend].sort(), Object.entries(p.activity.notNow).sort()]);

/** REC-04: rests cooked and dismissed recipes, then brings some back if Home would be too empty. */
function awake(p: Person, c: Catalogue, now: number) {
  const { cooked, notNow } = p.activity, last = (id: string) => Math.max(cooked[id] ?? 0, notNow[id] ?? 0);
  const all = suggestible(p, c, "home");
  const ready = all.filter((r) => !isAsleep(p, r.id, now));
  const dismissed = all.filter((r) => wasPassed(p, r.id, now)).sort((a, b) => notNow[a.id]! - notNow[b.id]!);
  const eaten = all.filter((r) => restsAfterEating(p, r.id, now) && !wasPassed(p, r.id, now)).sort((a, b) => last(a.id) - last(b.id));
  const returning = [...eaten, ...dismissed].slice(0, Math.max(0, S.homeMinimum - ready.length));
  return { ready, returning };
}

export function buildHome(p: Person, c: Catalogue, clock: Clock, previous?: DayOrder): Home {
  const { ready, returning } = awake(p, c, clock.now);
  const settings = settingsKey(p);
  let ranked = rank(ready, p, c);
  if (previous?.day === clock.day && previous.settings === settings) {
    const place = new Map(previous.order.map((id, i) => [id, i]));
    ranked = ranked.map((x, i) => ({ x, at: place.get(x.recipe.id) ?? previous.order.length + i }))
      .sort((a, b) => a.at - b.at).map(({ x }) => x);
  }
  const back = rank(returning, p, c);
  ranked.push(...returning.map((r) => back.find((x) => x.recipe.id === r.id)!));
  const dayOrder = { day: clock.day, settings, order: ranked.map((x) => x.recipe.id) };

  if (ranked.length < S.homeMinimum) {
    return {
      lead: null, dayOrder, suggestReviewingPreferences: true,
      collections: ranked.length ? [{ id: "all", title: "Recipes that fit you", recipes: ranked }] : [],
    };
  }

  const cooked = new Set(c.recipes.filter((r) => p.activity.cooked[r.id] !== undefined).map(cuisineKey));
  const isLiked = (x: Ranked) => cuisinePreference(x.recipe, p.tastes) === "like";
  const isTreat = (x: Ranked) => x.recipe.dishType === "dessert" || x.recipe.dishType === "snack";
  const isNew = (x: Ranked) => !cooked.has(cuisineKey(x.recipe));

  const arrange = (lead: Ranked): Collection[] => {
    const used = new Set([lead.recipe.id]);
    const pick = (id: Collection["id"], title: string, from: Ranked[]): Collection[] => {
      // HOM-10. They need few ingredients, so without this they would crowd out real meals.
      let treats = 0;
      const recipes = from.filter((x) => !used.has(x.recipe.id) && (!isTreat(x) || treats++ < S.treatsPerCollection)).slice(0, S.collectionMax);
      if (recipes.length < S.collectionMin) return [];
      for (const x of recipes) used.add(x.recipe.id);
      return [{ id, title, recipes }];
    };
    const indian = ranked.filter((x) => x.recipe.region);
    return [
      ...pick("kitchen", "From your kitchen", [
        ...ranked.filter((x) => x.match.group === "make_it_now"), ...ranked.filter((x) => x.match.group === "almost_there")]),
      ...pick("easy", "Easy everyday", ranked.filter((x) => x.recipe.difficulty === "easy")),
      ...pick("indian", "Explore Indian flavours", [...indian.filter(isNew), ...indian.filter((x) => !isNew(x))]),
      ...pick("new", "Try something new", ranked.filter((x) => cuisinePreference(x.recipe, p.tastes) === "explore" || isNew(x))),
    ];
  };

  const meal = mealForHour(clock.hour);
  let lead = bestFor(meal, ranked)!;
  let collections = arrange(lead);
  // REC-05: if a liked or new cuisine is available but appears nowhere, it takes the lead place.
  for (const wanted of [isLiked, isNew]) {
    const shown = [lead, ...collections.flatMap((x) => x.recipes)];
    const candidates = ranked.filter(wanted);
    if (!candidates.length || shown.some(wanted)) continue;
    const next = bestFor(meal, candidates)!;
    if (wanted === isNew && isLiked(lead) && !collections.some((x) => x.recipes.some(isLiked)) && !isLiked(next)) continue;
    lead = next;
    collections = arrange(lead);
  }
  return { lead, collections, suggestReviewingPreferences: false, dayOrder };
}

/** DIS-09. `seen` holds the ids already offered in this visit, latest last. */
export function surpriseMe(p: Person, c: Catalogue, now: number, seen: readonly string[] = [], random: () => number = Math.random) {
  const ranked = rank(suggestible(p, c, "surprise")
    .filter((r) => !isAsleep(p, r.id, now)), p, c);
  const pool = ranked.slice(0, Math.ceil(ranked.length / 2));
  if (!pool.length) return null;
  const fresh = pool.filter((x) => !seen.includes(x.recipe.id));
  // Once everything has been offered, start again, but not with the one just shown.
  const again = pool.length > 1 ? pool.filter((x) => x.recipe.id !== seen.at(-1)) : pool;
  const from = fresh.length ? fresh : again;
  return { pick: from[Math.min(from.length - 1, Math.floor(random() * from.length))]!, seenAll: fresh.length === 0 };
}
