import type { UNITS } from "./recipe.ts";

export type RecipeUnit = (typeof UNITS)[number];
export type Unit = RecipeUnit | "kg" | "l";
/** Only amounts of the same kind can be added or subtracted. */
export type Kind = "weight" | "volume" | "piece" | "clove" | "sprig";

const TABLE: Record<Exclude<Unit, "to_taste">, [Kind, number]> = {
  g: ["weight", 1], kg: ["weight", 1000],
  ml: ["volume", 1], l: ["volume", 1000], tsp: ["volume", 5], tbsp: ["volume", 15], cup: ["volume", 240],
  piece: ["piece", 1], clove: ["clove", 1], sprig: ["sprig", 1],
};

export interface Amount { kind: Kind; value: number }

export function toAmount(quantity: number | null | undefined, unit: Unit | undefined): Amount | undefined {
  if (quantity == null || !unit || unit === "to_taste") return undefined;
  const [kind, factor] = TABLE[unit];
  return { kind, value: quantity * factor };
}

const MANY: Partial<Record<Unit, string>> = { l: "litre", piece: "piece", cup: "cup", clove: "clove", sprig: "sprig" };
/** An amount as a person would say it: "800 g", "1 cup", "0.5 cup", "3 pieces". */
export const amountText = (quantity: number, unit: Unit): string => { const word = MANY[unit]; return `${quantity} ${word ? word + (quantity > 1 ? "s" : "") : unit}`; };

const FRACTIONS: Record<string, string> = { "0.25": "¼", "0.5": "½", "0.75": "¾" };
export function formatNumber(n: number): string {
  const whole = Math.floor(n);
  const f = FRACTIONS[String(n - whole)];
  return f ? `${whole || ""}${f}` : String(Math.round(n * 100) / 100);
}
