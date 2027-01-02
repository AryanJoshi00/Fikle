import * as z from "zod";
import { weekDays } from "./dates.ts";
import { toAmount, type Amount, type Kind } from "./measure.ts";
import { atHome, substituteAtHome } from "./matching.ts";
import { isAtHome, type Catalogue, type Kitchen, type KitchenItem } from "./person.ts";
import type { Plan } from "./plan.ts";
import type { SafetyProfile } from "./profile.ts";
import type { Recipe, RecipeLine } from "./recipe.ts";
import { assess } from "./safety.ts";

/** A tick remembers how much was needed, in grams, when it was made (SHP-07). */
export type Ticks = Record<string, number>;
export interface OwnItem { id: string; name: string; amount?: string; category: string; ticked: boolean }
/** Missing ingredients added from a recipe that is not planned (SHP-10). */
export interface Extra { recipeId: string; ingredient: string; servings: number; /** When it was added, in milliseconds since 1970. */ at?: number | undefined }
/** What is saved for one week. Everything else is worked out again each time. */
export interface ShoppingState { ticks: Ticks; own: OwnItem[]; extras: Extra[] }
export const shoppingStateSchema = z.strictObject({
  ticks: z.record(z.string(), z.number()),
  own: z.array(z.strictObject({ id: z.string(), name: z.string(), amount: z.string().optional(), category: z.string(), ticked: z.boolean() })),
  extras: z.array(z.strictObject({ recipeId: z.string(), ingredient: z.string(), servings: z.number(), at: z.number().optional() })),
});
export const emptyShopping = (): ShoppingState => ({ ticks: {}, own: [], extras: [] });

/**
 * SHP-13: what nobody ticked by the end of a week moves on to this week's list. Ticked things were bought, so they stay
 * behind. Dishes are not moved, because their day has passed. Returns this week's list and the earlier weeks without
 * what was moved, so that saving both can never leave something in two places.
 */
export function carryOver(current: ShoppingState, earlier: readonly ShoppingState[], recipes: readonly Recipe[]): { state: ShoppingState; earlier: ShoppingState[] } {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const grams = (e: Extra) => { const r = byId.get(e.recipeId); return r ? r.ingredients.reduce((n, l) => n + (l.ingredient === e.ingredient ? l.grams : 0), 0) * e.servings / r.servings : 0; };
  // A tick covers the amount it was made for. More added afterwards still has to be bought (SHP-07).
  const bought = (s: ShoppingState, id: string) => Object.hasOwn(s.ticks, id) && s.extras.reduce((n, e) => n + (e.ingredient === id ? grams(e) : 0), 0) <= s.ticks[id]! + 0.5;
  const own = new Map<string, OwnItem>(), extras = new Map<string, Extra>();
  for (const s of earlier) {
    for (const o of s.own) if (!o.ticked) own.set(o.id, o);
    for (const e of s.extras) if (!bought(s, e.ingredient)) extras.set(`${e.recipeId} ${e.ingredient}`, e);
  }
  for (const o of current.own) own.delete(o.id);
  for (const e of current.extras) extras.delete(`${e.recipeId} ${e.ingredient}`); // this week's choice is the latest
  return {
    state: own.size + extras.size ? { ...current, own: [...own.values(), ...current.own], extras: [...extras.values(), ...current.extras] } : current,
    earlier: earlier.map((s) => ({ ...s, own: s.own.filter((o) => o.ticked), extras: s.extras.filter((e) => bought(s, e.ingredient)) })),
  };
}

export interface ShoppingItem {
  ingredient: string; name: string; category: string;
  /** Still to buy. In "Please check" this is the full amount needed. */
  toBuy: Amount; grams: number; text: string;
  /** Everything the dishes need, in grams, before using the kitchen. */
  neededGrams: number;
  optional: boolean; /** Only here because someone added it from a recipe that is not planned, so it can be taken off again. */ added: boolean; recipes: string[]; ticked: boolean; amountChanged: boolean;
  /** Why it is under "Please check": something at home can replace it, e.g. "You have basmati rice, which also works". */
  note?: string;
}
export interface ShoppingList {
  main: { category: string; items: ShoppingItem[] }[];
  pleaseCheck: ShoppingItem[];
  makeSureYouHave: ShoppingItem[];
  /** Needed, but the kitchen already has enough. */
  covered: string[];
  own: OwnItem[];
}

interface Need { planned: boolean; grams: number; kinds: Partial<Record<Kind, number>>; lines: number; optional: boolean; recipes: Set<string>; from: RecipeLine[] }

function collect(needs: Map<string, Need>, r: Recipe, servings: number, only?: string): void {
  for (const l of r.ingredients) {
    if (l.ingredient === "water" || (only && l.ingredient !== only)) continue;
    const n = needs.get(l.ingredient) ?? { planned: false, grams: 0, kinds: {}, lines: 0, optional: true, recipes: new Set<string>(), from: [] };
    const by = servings / r.servings;
    n.grams += l.grams * by;
    n.lines += 1;
    if (!only) n.planned = true;
    n.from.push(l);
    const a = toAmount(l.quantity, l.unit);
    if (a) n.kinds[a.kind] = (n.kinds[a.kind] ?? 0) + a.value * by;
    if (l.role === "essential") n.optional = false;
    n.recipes.add(r.name);
    needs.set(l.ingredient, n);
  }
}

/** Use the recipes' own measure when they all agree on one, otherwise grams, which every recipe has. */
function total(n: Need, liquid: boolean): Amount {
  const kinds = Object.entries(n.kinds) as [Kind, number][];
  const [first] = kinds;
  return first && kinds.length === 1 && (first[0] === "piece" || (liquid && first[0] === "volume") || first[0] === "clove" || first[0] === "sprig")
    ? { kind: first[0], value: first[1] } : { kind: "weight", value: n.grams };
}

const EPS = 1e-6;

/** What is still needed after using the kitchen, or undefined if the two cannot be compared. */
function remaining(need: Amount, n: Need, item: KitchenItem, gramsPerMl: number | undefined): { left: Amount; share: number } | undefined {
  const have = toAmount(item.quantity, item.unit);
  if (!have) return undefined;
  let required: number | undefined;
  let available = have.value;
  if (have.kind === "weight") required = n.grams;
  else if (have.kind === "volume" && gramsPerMl) { required = n.grams; available = have.value * gramsPerMl; }
  else if (Object.keys(n.kinds).length === 1) required = n.kinds[have.kind];
  if (required === undefined || required <= 0) return undefined;
  const share = Math.max(0, required - available) / required;
  return { left: { kind: need.kind, value: need.value * share }, share };
}

/** Rounds up, so the list never tells someone to buy too little. */
export function shoppingText(a: Amount): string {
  const up = (n: number, step: number) => Math.ceil(n / step - EPS) * step;
  if (a.kind === "weight") {
    const g = a.value > 50 ? up(a.value, 5) : up(a.value, 1);
    return g >= 1000 ? `${Number(up(g / 1000, 0.05).toFixed(2))} kg` : `${g} g`;
  }
  if (a.kind === "volume") return `${up(a.value, a.value > 50 ? 5 : 1)} ml`;
  const n = up(a.value, 1);
  return a.kind === "piece" ? String(n) : `${n} ${a.kind}${n > 1 ? "s" : ""}`;
}

export interface ShoppingInput {
  week: string; today: string; plan: Plan; kitchen: Kitchen; safety: SafetyProfile; state: ShoppingState;
  /** When each recipe was last cooked. */
  cooked?: Record<string, number>;
}

export function buildShoppingList(x: ShoppingInput, c: Catalogue): ShoppingList {
  const days = weekDays(x.week);
  const byId = new Map(c.recipes.map((r) => [r.id, r]));
  const usable = (id: string) => {
    const r = byId.get(id);
    return r && assess(r, x.safety, c.ingredients).status !== "blocked" ? r : undefined; // SAF-04
  };
  const needs = new Map<string, Need>();
  const planned = new Set<string>();
  for (const d of x.plan) {
    if (d.cooked || d.date < x.today || !days.includes(d.date)) continue; // SHP-01
    const r = usable(d.recipeId);
    if (r) { collect(needs, r, d.servings); planned.add(r.id); }
  }
  if (days.includes(x.today)) {
    for (const e of x.state.extras) {
      if (planned.has(e.recipeId)) continue; // already counted in full
      if ((x.cooked?.[e.recipeId] ?? -1) > (e.at ?? 0)) continue; // cooked since, so nothing more to buy for it (SHP-10)
      const r = usable(e.recipeId);
      if (r) collect(needs, r, e.servings, e.ingredient);
    }
  }

  const home = atHome(x.kitchen, c.ingredients);
  const main: ShoppingItem[] = [];
  const pleaseCheck: ShoppingItem[] = [];
  const makeSureYouHave: ShoppingItem[] = [];
  const covered: string[] = [];
  for (const [id, n] of needs) {
    const ing = c.ingredients.get(id)!;
    const need = total(n, ing.liquid ?? false);
    const make = (toBuy: Amount, share: number): ShoppingItem => {
      const grams = n.grams * share;
      const tick = Object.hasOwn(x.state.ticks, id) ? x.state.ticks[id] : undefined;
      const rose = tick !== undefined && grams > tick + 0.5;
      return {
        ingredient: id, name: ing.name, category: ing.category, toBuy, grams, neededGrams: n.grams,
        text: n.lines && toBuy.value > EPS ? shoppingText(toBuy) : "to taste",
        optional: n.optional, added: !n.planned, recipes: [...n.recipes], ticked: tick !== undefined && !rose, amountChanged: rose,
      };
    };
    if (ing.kind === "basic") { makeSureYouHave.push(make(need, 1)); continue; }

    const item = x.kitchen.items.find((i) => i.ingredient === id && isAtHome(i));
    if (item) {
      const r = remaining(need, n, item, ing.gramsPerMl);
      if (!r) pleaseCheck.push(make(need, 1));
      else if (r.share <= EPS) covered.push(id);
      else main.push(make(r.left, r.share));
      continue;
    }
    if (home.has(id)) { pleaseCheck.push(make(need, 1)); continue; } // a ticked staple, or a variety of it
    // SHP-12: only when every dish that needs it can use something else at home.
    const swaps = n.from.map((l) => substituteAtHome(l, home, x.safety, c.ingredients));
    if (swaps.every((s) => s !== undefined)) {
      const names = [...new Set(swaps)].map((s) => c.ingredients.get(s)!.name.toLowerCase());
      pleaseCheck.push({ ...make(need, 1), note: `You have ${names.join(" and ")}, which also work${names.length > 1 ? "" : "s"}` });
    } else main.push(make(need, 1));
  }

  const byName = (a: ShoppingItem, b: ShoppingItem) => a.name.localeCompare(b.name, "en");
  const order = [...new Set(c.ingredients.all().map((i) => i.category))];
  return {
    main: order.map((category) => ({ category, items: main.filter((i) => i.category === category).sort(byName) })).filter((g) => g.items.length),
    pleaseCheck: pleaseCheck.sort(byName), makeSureYouHave: makeSureYouHave.sort(byName), covered: covered.sort(),
    own: x.state.own,
  };
}

const allItems = (l: ShoppingList) => [...l.main.flatMap((g) => g.items), ...l.pleaseCheck, ...l.makeSureYouHave];

export function tick(state: ShoppingState, l: ShoppingList, ingredient: string, on: boolean): ShoppingState {
  const ticks = { ...state.ticks };
  delete ticks[ingredient];
  if (on) {
    const item = allItems(l).find((i) => i.ingredient === ingredient);
    if (!item) throw new Error("That item is no longer on the list");
    ticks[ingredient] = item.grams;
  }
  return { ...state, ticks };
}

/** RCP-03 and KIT-10. Adding the same ingredient from the same recipe twice keeps the latest amount. */
export function addExtras(state: ShoppingState, recipeId: string, ingredients: string[], servings: number, at?: number): ShoppingState {
  const kept = state.extras.filter((e) => !(e.recipeId === recipeId && ingredients.includes(e.ingredient)));
  return { ...state, extras: [...kept, ...[...new Set(ingredients)].map((ingredient) => ({ recipeId, ingredient, servings, ...(at === undefined ? {} : { at }) }))] };
}

/** SHP-08: plain text for WhatsApp or notes. Leaves out anything already ticked. */
export function copyText(l: ShoppingList): string {
  const row = (i: ShoppingItem) => `- ${i.name}: ${i.text}${i.optional ? " (optional)" : ""}${i.note ? ` (${i.note[0]!.toLowerCase()}${i.note.slice(1)})` : ""}`;
  const block = (title: string, rows: string[]) => (rows.length ? [[title, ...rows].join("\n")] : []);
  const left = (xs: ShoppingItem[]) => xs.filter((i) => !i.ticked).map(row);
  return [
    ...l.main.flatMap((g) => block(g.category, left(g.items))),
    ...block("Other", l.own.filter((o) => !o.ticked).map((o) => `- ${o.name}${o.amount ? `: ${o.amount}` : ""}`)),
    ...block("Please check at home", left(l.pleaseCheck)),
  ].join("\n\n");
}

/**
 * SHP-09: moves ticked purchases into the kitchen and clears their ticks and extras.
 * If the old amount was unknown or cannot be added to, it stays unknown, and the item keeps its tick
 * so that the list does not ask about it again.
 */
export function moveTickedToKitchen(state: ShoppingState, l: ShoppingList, kitchen: Kitchen, today = ""): { state: ShoppingState; kitchen: Kitchen } {
  const bought = [...l.main.flatMap((g) => g.items), ...l.pleaseCheck].filter((i) => i.ticked);
  const ids = new Set(bought.map((i) => i.ingredient));
  const unitOf: Record<Kind, NonNullable<KitchenItem["unit"]>> = { weight: "g", volume: "ml", piece: "piece", clove: "clove", sprig: "sprig" };
  // Some of it is still the old food, so its date stays, unless it has passed (KIT-17).
  const fresh = bought.map((i): KitchenItem => { const old = kitchen.items.find((k) => k.ingredient === i.ingredient && isAtHome(k)); return { ...merged(i), ...(old?.useBy && old.useBy >= today ? { useBy: old.useBy } : {}) }; });
  function merged(i: ShoppingItem): KitchenItem {
    const old = kitchen.items.find((k) => k.ingredient === i.ingredient && isAtHome(k));
    const had = old && toAmount(old.quantity, old.unit);
    if (had?.kind === "weight" && !kitchen.staples.includes(i.ingredient)) {
      return { ingredient: i.ingredient, quantity: Math.ceil((had.value + i.grams) * 100) / 100, unit: "g" };
    }
    if ((old && had?.kind !== i.toBuy.kind) || kitchen.staples.includes(i.ingredient)) return { ingredient: i.ingredient };
    // Whole pieces are bought, and rounding is always up so that a bought item cannot look short.
    const bit = i.toBuy.kind === "weight" || i.toBuy.kind === "volume" ? 100 : 1;
    return { ingredient: i.ingredient, quantity: (had?.value ?? 0) + Math.ceil(i.toBuy.value * bit) / bit, unit: unitOf[i.toBuy.kind] };
  }
  const known = new Set(fresh.filter((i) => i.quantity !== undefined).map((i) => i.ingredient));
  return {
    state: {
      ...state,
      ticks: {
        ...Object.fromEntries(Object.entries(state.ticks).filter(([id]) => !ids.has(id))),
        ...Object.fromEntries(bought.filter((i) => !known.has(i.ingredient)).map((i) => [i.ingredient, i.neededGrams])),
      },
      extras: state.extras.filter((e) => !ids.has(e.ingredient)),
    },
    kitchen: { ...kitchen, items: [...kitchen.items.filter((k) => !ids.has(k.ingredient)), ...fresh] },
  };
}

/** SHP-06: people's own items, including things that are not food. */
export const ownItemInput = z.strictObject({ name: z.string().trim().min(1, "Type an item").max(80, "Use up to 80 characters"), amount: z.string().trim().max(40, "Use up to 40 characters").optional() });
export type OwnItemInput = z.infer<typeof ownItemInput>;
export function saveOwnItem(s: ShoppingState, id: string, input: OwnItemInput): ShoppingState {
  const item = { id, name: input.name, ...(input.amount ? { amount: input.amount } : {}), category: "Other", ticked: s.own.find((o) => o.id === id)?.ticked ?? false };
  return { ...s, own: s.own.some((o) => o.id === id) ? s.own.map((o) => (o.id === id ? item : o)) : [...s.own, item] };
}
export const tickOwnItem = (s: ShoppingState, id: string, ticked: boolean): ShoppingState => ({ ...s, own: s.own.map((o) => (o.id === id ? { ...o, ticked } : o)) });
export const removeOwnItem = (s: ShoppingState, id: string): ShoppingState => ({ ...s, own: s.own.filter((o) => o.id !== id) });
/** Removes something added from a recipe that is not planned. */
export const removeExtra = (s: ShoppingState, ingredient: string): ShoppingState => ({ ...s, extras: s.extras.filter((e) => e.ingredient !== ingredient) });
