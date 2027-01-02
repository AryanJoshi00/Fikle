import "server-only";
import { startAhead } from "../domain/ahead.ts";
import { addDays, weekStart } from "../domain/dates.ts";
import { WEEKS_EITHER_SIDE } from "../domain/plan.ts";
import { estimateNutrition, nutritionTags } from "../domain/nutrition.ts";
import { atHome, matchRecipe, substituteAtHome } from "../domain/matching.ts";
import { DIET_NAME } from "../domain/onboarding.ts";
import { cuisineKey } from "../domain/person.ts";
import { suggestible, type Ranked } from "../domain/ranking.ts";
import { pairings, smallPhoto, type Recipe } from "../domain/recipe.ts";
import { allergyNotice, allowedSubstitutes, allowedVideos, assess, equipmentNote } from "../domain/safety.ts";
import { fitsDiet } from "../domain/search.ts";
import { MAX_SERVINGS, scaleAmount } from "../domain/servings.ts";
import { CUISINE_WORD, EQUIPMENT_NAME, NUTRITION_LABEL, SPICE_NAME } from "../domain/vocabulary.ts";
import { closest } from "../domain/similar.ts";
import { aheadLabel, minutesText, totalMinutes, waitText } from "../domain/timing.ts";
import { cookTwice } from "../domain/leftovers.ts";
import { hasArt } from "../art/list.ts";
import type { AheadCard } from "../ui/start-ahead.tsx";
import type { Me } from "./app.ts";
import type { OnList } from "./service.ts";

/** Turns recipes into exactly what a screen shows. Nothing else is sent to the browser. */

export { minutesText };
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
export const cuisineName = (r: Recipe) => CUISINE_WORD[cuisineKey(r)];

/** Worked out from the ingredients, optional ones included. */
function dietTag(r: Recipe, m: Me): string {
  const fits = (["vegan", "vegetarian", "eggetarian", "pescatarian"] as const).find((d) => fitsDiet(r, d, m.x.catalogue));
  return fits === "eggetarian" ? "Contains egg" : fits === "pescatarian" ? "Contains fish or seafood" : fits ? DIET_NAME[fits] : "Contains meat";
}
export function tagsFor(r: Recipe, m: Me): string[] {
  return [dietTag(r, m), ...nutritionTags(estimateNutrition(r, m.x.catalogue.nutrition)).map((t) => NUTRITION_LABEL[t])];
}

export interface Card {
  id: string; name: string; time: string; cuisine: string; tags: string[]; saved: boolean; draft: boolean;
  photo: PhotoView | null; /** Shown while there is no photo. */ art: string; reason?: string; note?: string; planMeal: string; /** "Soak 8 hr or overnight": only when it can't be made right away (RCP-14). */ ahead?: string;
  /** Other dishes that make a meal with it (RCP-13). */ goesWith: { id: string; name: string }[];
}
export interface PhotoView { src: string; small: string; alt: string }
/** Each photo is stored large and small (see scripts/recipe.ts), so lists stay quick on a phone. */
export const photoOf = (r: Recipe): PhotoView | null => (r.photo ? { src: `/photos/${r.photo.file}`, small: `/photos/${smallPhoto(r.photo.file)}`, alt: r.photo.description } : null);
export const artOf = (id: string): string => `/dishes/${hasArt(id) ? id : "_any"}.svg`;
/** What a dish looks like, for places that show little else about it. */
export const pictureOf = (r: Recipe) => ({ photo: photoOf(r), art: artOf(r.id) });
/** RCP-13. These are suggestions, so whatever Fickle would not suggest to this person is left out. Worked out once for each request. */
const offered = new WeakMap<Me["d"], ReadonlySet<string>>();
export function goesWith(r: Recipe, m: Me): Recipe[] {
  let ok = offered.get(m.d);
  if (!ok) offered.set(m.d, ok = new Set(suggestible(m.d.person, m.x.catalogue, "plan_suggestions").map((o) => o.id)));
  return pairings(r, m.x.catalogue.recipes).filter((o) => ok.has(o.id)).slice(0, 6);
}
const LEFTOVER_WORD: Record<Recipe["leaves"][number], string> = { cooked_rice: "plain rice", cooked_dal: "plain dal", cooked_chickpeas: "boiled chickpeas", cooked_beans: "boiled beans", cooked_vegetables: "vegetables", boiled_potato: "boiled potatoes", flatbread: "rotis", cooked_chicken: "chicken" };
/** HOM-07. The time includes any soaking, so nobody is caught out. */
export function card(r: Recipe, m: Me, more: { reason?: string | undefined; note?: string | undefined } = {}): Card {
  const ahead = aheadLabel(r), wait = r.minutes.waiting ? ` + ${minutesText(r.minutes.waiting)} waiting` : "";
  return {
    id: r.id, name: r.name, time: minutesText(r.minutes.prep + r.minutes.cook) + wait, cuisine: cuisineName(r), tags: tagsFor(r, m).slice(0, 2),
    saved: m.d.person.activity.saved.includes(r.id), draft: r.status === "draft", photo: photoOf(r), art: artOf(r.id), planMeal: r.meals[0]!, goesWith: goesWith(r, m).map((o) => ({ id: o.id, name: o.name })),
    ...(ahead ? { ahead } : {}), ...(more.reason ? { reason: more.reason } : {}), ...(more.note ? { note: more.note } : {}),
  };
}
export const rankedCard = (x: Ranked & { note?: string }, m: Me) => card(x.recipe, m, { reason: x.reason, note: x.note });

export const nameOf = (m: Me, id: string) => m.x.catalogue.ingredients.get(id)?.name ?? id;
const lower = (m: Me, id: string) => nameOf(m, id).toLowerCase();

export interface MatchCard extends Card { have: number; needed: number; missing: { id: string; name: string }[]; using: string[]; needMore: string[]; /** Everything missing is on this week's shopping list. */ listed: boolean }
export function matchCard(x: Ranked, m: Me, onList: OnList): MatchCard {
  const listed = onList(x.recipe.name);
  return {
    ...card(x.recipe, m), have: x.match.have.length, needed: x.match.have.length + x.match.missing.length,
    missing: x.match.missing.map((id) => ({ id, name: nameOf(m, id) })),
    listed: x.match.missing.length > 0 && x.match.missing.every((id) => listed.has(id)),
    using: x.match.using.map((u) => `Use ${lower(m, u.use)} instead of ${lower(m, u.insteadOf)}`),
    needMore: x.match.mayNeedMore.map((id) => `You may need more ${lower(m, id)}`),
  };
}

/** One dish to swipe on (NOW-02). */
export interface SwipeCard extends Card { prep: string; cook: string; waiting?: string; total: string; have: number; missing: string[]; diet: string; nutrition?: string; /** What to show next after "Something similar". */ similar: string[] }
export function swipeCards(xs: readonly Ranked[], m: Me): SwipeCard[] {
  const all = xs.map((x) => x.recipe);
  return xs.map((x) => {
    const r = x.recipe, n = estimateNutrition(r, m.x.catalogue.nutrition);
    return {
      ...card(r, m, { reason: x.reason }), prep: minutesText(r.minutes.prep), cook: minutesText(r.minutes.cook), ...(r.minutes.waiting ? { waiting: minutesText(r.minutes.waiting) } : {}), total: minutesText(totalMinutes(r)),
      have: x.match.have.length, missing: x.match.missing.map((id) => lower(m, id)), diet: dietTag(r, m), similar: closest(r, all),
      ...(n.reliable ? { nutrition: `About ${n.perServing.calories} kcal and ${n.perServing.protein} g protein a serving` } : {}),
    };
  });
}
/** RCP-13: what each dish brings to the plate. */
const PART: Record<Recipe["dishType"], string> = { main: "For the main dish", side: "On the side", bread_or_rice: "For rice or bread", breakfast: "To eat with it", snack: "To nibble", dessert: "Something sweet" };
const listed = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** HOM-11 */
export const aheadCards = (m: Me): AheadCard[] => startAhead(m.d.plan, m.x.clock, m.d.started, m.d.person.safety, m.x.catalogue).map((a) => ({
  dish: a.dish, recipeId: a.recipeId, name: a.name, what: a.what[0]!.toLowerCase() + a.what.slice(1), when: a.when ?? "Start as soon as you can",
  why: `For ${a.date === m.x.clock.day ? "today’s" : "tomorrow’s"} ${a.meal}, ${a.name}. Allow ${minutesText(a.minutes)}${a.when ? "." : ", so it may not be ready in time."}`,
}));

export type RecipeView = Exclude<ReturnType<typeof recipeView>, null | { blocked: true }>;
/** R1, or R2 when the profile blocks it. R2 carries no ingredients, method or videos at all (SAF-03). */
export function recipeView(id: string, m: Me, onList: ReadonlySet<string>) {
  const { catalogue: c, clock } = m.x, { person, plan } = m.d;
  const r = c.recipes.find((y) => y.id === id);
  if (!r) return null;
  const a = assess(r, person.safety, c.ingredients);
  if (a.status === "blocked") {
    return { blocked: true as const, id, name: r.name, reasons: a.blocks.map((b) => b.message), saved: person.activity.saved.includes(id) };
  }
  const home = atHome(person.kitchen, c.ingredients);
  const every = Array.from({ length: MAX_SERVINGS }, (_, i) => i + 1);
  const more = every.map((n) => new Set(matchRecipe(r, person.kitchen, person.safety, c.ingredients, n).mayNeedMore));
  const ingredients = r.ingredients.map((l) => {
    const basic = c.ingredients.get(l.ingredient)!.kind === "basic";
    const swap = basic || home.has(l.ingredient) ? undefined : substituteAtHome(l, home, person.safety, c.ingredients);
    return {
      id: l.ingredient, name: nameOf(m, l.ingredient), preparation: l.preparation, role: l.role,
      status: basic ? "basic" as const : home.has(l.ingredient) ? "home" as const : swap ? "swap" as const : "missing" as const,
      swap: swap ? lower(m, swap) : undefined, onList: onList.has(l.ingredient),
      amounts: every.map((n) => scaleAmount(l, r.servings, n).text), needMore: more.map((s) => s.has(l.ingredient)),
      substitutes: allowedSubstitutes(l, person.safety, c.ingredients).map((s) => ({ name: nameOf(m, s.ingredient), effect: s.effect, amounts: every.map((n) => scaleAmount(s, r.servings, n).text) })),
    };
  });
  const n = estimateNutrition(r, c.nutrition);
  return {
    ...card(r, m, { note: equipmentNote(a) }), blocked: false as const, description: r.description, otherNames: r.otherNames,
    region: r.region ? (CUISINE_WORD[r.region].endsWith(r.cuisine) ? CUISINE_WORD[r.region] : `${CUISINE_WORD[r.region]}, ${r.cuisine}`) : r.cuisine, allTags: tagsFor(r, m), meals: r.meals, yields: r.yield,
    prep: minutesText(r.minutes.prep), cook: minutesText(r.minutes.cook), waiting: r.minutes.waiting ? minutesText(r.minutes.waiting) : undefined,
    total: minutesText(r.minutes.prep + r.minutes.cook + r.minutes.waiting), difficulty: capital(r.difficulty), spice: SPICE_NAME[r.spice],
    baseServings: r.servings, servings: person.tastes.servings, allergyNotice: allergyNotice(person.safety), ingredients,
    equipment: r.equipment.map((e) => ({ name: EQUIPMENT_NAME[e.needs], alternative: e.alternative?.verified ? e.alternative.method : undefined })), utensils: r.utensils,
    method: r.method, tips: r.tips, storage: r.storage, variations: r.variations, serveWith: r.serveWith, safetyNotes: r.safetyNotes,
    videos: allowedVideos(r, person.safety, c.ingredients).map((v) => ({ url: v.url, title: v.title, channel: v.channel, language: v.language, note: v.note })),
    nutrition: { values: n.perServing, reliable: n.reliable, notCounted: n.notCounted.map((i) => lower(m, i)) },
    rating: person.activity.ratings[id] ?? null, neverRecommend: person.activity.neverRecommend.includes(id),
    plannedToday: plan.some((p) => p.recipeId === id && p.date === clock.day && !p.cooked),
    waits: r.waits.map(waitText),
    myNote: m.d.recipeNotes[id] ?? "", pairs: goesWith(r, m).map((o) => card(o, m, { reason: PART[o.dishType] })),
    twice: cookTwice(r, person, c).map((t) => ({
      id: t.recipe.id, name: t.recipe.name, picture: pictureOf(t.recipe),
      why: t.extra ? `Make extra ${LEFTOVER_WORD[t.extra.food]} now. ${t.extra.how}` : `Also uses ${listed(t.shares.map((i) => lower(m, i)))}, so you can buy or prepare it once.`,
    })),
  };
}

/** Days a dish can be planned for: today up to the end of the last allowed week (PLN-01). */
export function planDays(today: string): { date: string; label: string }[] {
  const last = addDays(weekStart(today), 7 * WEEKS_EITHER_SIDE + 6);
  const out: { date: string; label: string }[] = [];
  for (let d = today, i = 0; d <= last; d = addDays(d, 1), i++) out.push({ date: d, label: i === 0 ? `Today, ${dayText(d)}` : i === 1 ? `Tomorrow, ${dayText(d)}` : dayText(d) });
  return out;
}
const at = (d: string) => new Date(`${d}T00:00:00Z`);
const format = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }); return (d: string) => f.format(at(d)); };
export const dayText = format({ weekday: "short", day: "numeric", month: "short" });
export const dayName = format({ weekday: "long" });
export const shortDay = format({ weekday: "short" });
export const dayNumber = format({ day: "numeric" });
export const dateText = format({ day: "numeric", month: "long" });
export function weekText(start: string): string {
  const end = addDays(start, 6);
  return start.slice(0, 7) === end.slice(0, 7) ? `${dayNumber(start)} to ${dateText(end)}` : `${dateText(start)} to ${dateText(end)}`;
}
/** Every ingredient, for choosing from a list. */
export const foodOptions = (m: { x: Me["x"] }) => m.x.catalogue.ingredients.all().map((i) => ({ id: i.id, name: i.name, also: i.aliases }));
export type FoodOption = ReturnType<typeof foodOptions>[number];
