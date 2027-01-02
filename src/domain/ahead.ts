import { addDays } from "./dates.ts";
import type { Clock } from "./home.ts";
import type { Catalogue } from "./person.ts";
import type { Plan } from "./plan.ts";
import type { SafetyProfile } from "./profile.ts";
import { START_AHEAD_FROM, type Recipe } from "./recipe.ts";
import { assess } from "./safety.ts";
import type { Meal } from "./vocabulary.ts";

/** Dishes for today and tomorrow that need soaking or resting first (HOM-11). */
export interface Ahead {
  dish: string; recipeId: string; name: string; date: string; meal: Meal;
  /** "Soak the rajma" */
  what: string; minutes: number;
  /** "Tonight, before bed", "Today by about 3 pm", or undefined when it may be too late. */
  when: string | undefined;
}

/** Roughly when each meal is eaten. Only used to say when to start. */
export const EATEN_AT: Record<Meal, number> = { breakfast: 8, lunch: 13, snack: 17, dinner: 20, dessert: 20 };
const clockHour = (h: number) => (h === 12 ? "noon" : `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`);

/** What a tick belongs to. Another recipe or another day needs its own soaking. */
export const startedKey = (d: { recipeId: string; date: string }) => `${d.recipeId} ${d.date}`;

function when(r: Recipe, meal: Meal, tomorrow: boolean, hour: number): string | undefined {
  // Hours counted from midnight today, so 32 is 8 tomorrow morning.
  const eaten = EATEN_AT[meal] + (tomorrow ? 24 : 0), start = Math.floor(eaten - (r.minutes.waiting + r.minutes.prep + r.minutes.cook) / 60);
  if (start <= hour) return eaten - hour >= r.minutes.waiting / 60 ? "Start now" : undefined;
  if (start >= 31) return `Tomorrow by about ${clockHour(start - 24)}`;
  if (start >= 21) return "Tonight, before bed";
  return `Today by about ${clockHour(start)}`;
}

/** `started` holds the keys already ticked off. Blocked recipes are never mentioned (SAF-04). */
export function startAhead(plan: Plan, clock: Clock, started: ReadonlySet<string>, safety: SafetyProfile, c: Catalogue): Ahead[] {
  const next = addDays(clock.day, 1), told = new Set<string>();
  return plan.flatMap((d): (Ahead & { order: number })[] => {
    const tomorrow = d.date === next;
    if (d.cooked || (d.date !== clock.day && !tomorrow) || started.has(startedKey(d))) return [];
    if (!tomorrow && clock.hour > EATEN_AT[d.meal]) return []; // that meal has passed
    if (told.has(startedKey(d))) return []; // planned twice that day: one lot of soaking
    const r = c.recipes.find((x) => x.id === d.recipeId);
    if (!r?.startAhead || r.minutes.waiting < START_AHEAD_FROM || assess(r, safety, c.ingredients).status === "blocked") return [];
    told.add(startedKey(d));
    return [{ dish: d.id, recipeId: r.id, name: r.name, date: d.date, meal: d.meal, what: r.startAhead, minutes: r.minutes.waiting, when: when(r, d.meal, tomorrow, clock.hour),
      order: EATEN_AT[d.meal] + (tomorrow ? 24 : 0) - r.minutes.waiting / 60 }];
  }).sort((a, b) => a.order - b.order).map(({ order: _, ...a }) => a);
}
