import type { Filters } from "./search.ts";
import { CUISINE_KEYS, CUISINE_WORD, DIET_PATTERNS, DIFFICULTIES, EQUIPMENT, EQUIPMENT_NAME, MEALS, MOOD_NAME, MOODS, NUTRITION_LABEL, NUTRITION_TAGS, SPICE_NAME, SPICES, TIME_NAME, TIMES } from "./vocabulary.ts";

/** Filters live in the page address, so Back, refresh and tabs all keep them. Unknown values are ignored. */
export type FilterGroup = keyof Filters;
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const DIET: Record<string, string> = { vegetarian: "Vegetarian", eggetarian: "Eggetarian", vegan: "Vegan", pescatarian: "Pescatarian", non_vegetarian: "Non-vegetarian", jain: "Suggested Jain list" };

const from = (keys: readonly string[], label: (k: string) => string) => keys.map((value) => ({ value, label: label(value) }));
export const FILTER_GROUPS: { id: FilterGroup; title: string; options: { value: string; label: string }[] }[] = [
  { id: "diet", title: "Diet", options: from(DIET_PATTERNS.filter((d) => d !== "custom"), (d) => DIET[d]!) },
  { id: "meal", title: "Meal", options: from(MEALS, capital) },
  { id: "time", title: "Total time, waiting included", options: from(TIMES, (t) => TIME_NAME[t as keyof typeof TIME_NAME]) },
  { id: "mood", title: "In the mood for", options: from(MOODS, (m) => MOOD_NAME[m as keyof typeof MOOD_NAME]) },
  { id: "cuisine", title: "Cuisine and region", options: from(CUISINE_KEYS, (k) => CUISINE_WORD[k as keyof typeof CUISINE_WORD]) },
  { id: "difficulty", title: "Difficulty", options: from(DIFFICULTIES, capital) },
  { id: "spice", title: "Spice", options: from(SPICES, (s) => SPICE_NAME[s as keyof typeof SPICE_NAME]) },
  { id: "equipment", title: "Uses", options: from(EQUIPMENT, (e) => EQUIPMENT_NAME[e as keyof typeof EQUIPMENT_NAME]) },
  { id: "nutrition", title: "Nutrition (estimated)", options: from(NUTRITION_TAGS, (n) => NUTRITION_LABEL[n as keyof typeof NUTRITION_LABEL]) },
];

export interface Browse { q: string; filters: Filters; sort: "recommended" | "a_to_z" }
export type RawParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function readBrowse(p: RawParams): Browse {
  const filters: Record<string, string[]> = {};
  for (const g of FILTER_GROUPS) {
    const chosen = [...new Set(one(p[g.id]).split(","))].filter((v) => g.options.some((o) => o.value === v));
    if (chosen.length) filters[g.id] = chosen;
  }
  return { q: one(p["q"]).slice(0, 100).trim(), filters: filters as Filters, sort: one(p["sort"]) === "az" ? "a_to_z" : "recommended" };
}
export function writeBrowse(b: Browse): string {
  const p = new URLSearchParams();
  if (b.q) p.set("q", b.q);
  for (const g of FILTER_GROUPS) if (b.filters[g.id]?.length) p.set(g.id, b.filters[g.id]!.join(","));
  if (b.sort === "a_to_z") p.set("sort", "az");
  return p.toString();
}
export const toggleFilter = (f: Filters, group: FilterGroup, value: string): Filters => {
  const had = (f[group] ?? []) as string[];
  const next: Record<string, unknown> = { ...f, [group]: had.includes(value) ? had.filter((v) => v !== value) : [...had, value] };
  if (!(next[group] as string[]).length) delete next[group];
  return next as Filters;
};
