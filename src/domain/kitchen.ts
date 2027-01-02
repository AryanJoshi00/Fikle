import * as z from "zod";
import type { IngredientList } from "./ingredients.ts";
import { addDays } from "./dates.ts";
import { isAtHome, type Kitchen, type KitchenItem } from "./person.ts";

/** Changes to the kitchen list (PRD 8.1). Adding is in person.ts. */
export const KITCHEN_UNITS = ["g", "kg", "ml", "l", "piece", "cup", "tbsp", "tsp", "clove", "sprig"] as const;
export const amountSchema = z.strictObject({
  quantity: z.number("Enter a number").positive("Enter an amount above 0").max(100_000, "That amount is too large"), unit: z.enum(KITCHEN_UNITS),
});
export type KitchenAmount = z.infer<typeof amountSchema>;
export const kitchenItemSchema = z.strictObject({
  ingredient: z.string().min(1), quantity: z.number().optional(), unit: z.enum(KITCHEN_UNITS).optional(), finished: z.boolean().optional(), useBy: z.iso.date().optional(),
});
export const kitchenSchema = z.strictObject({ items: z.array(kitchenItemSchema), staples: z.array(z.string()), notes: z.array(z.string()) });

/** Leaving the amount out makes it unknown. Setting one also brings a finished item back. */
export const setAmount = (k: Kitchen, ingredient: string, amount?: KitchenAmount): Kitchen =>
  ({ ...k, items: k.items.map((i) => (i.ingredient === ingredient ? { ingredient, ...amount, ...(i.useBy && !i.finished ? { useBy: i.useBy } : {}) } : i)) });
/** KIT-17. Leaving the date out removes it. */
export const setUseBy = (k: Kitchen, ingredient: string, useBy?: string): Kitchen =>
  ({ ...k, items: k.items.map(({ useBy: old, ...i }) => (i.ingredient === ingredient ? { ...i, ...(useBy ? { useBy } : {}) } : { ...i, ...(old ? { useBy: old } : {}) })) });
export const SOON_DAYS = 3;
/** KIT-17: what to use in the next days, soonest first. Food past its date is never pushed into a recipe. */
export const useSoon = (k: Kitchen, today: string): KitchenItem[] =>
  k.items.filter((i) => isAtHome(i) && i.useBy && i.useBy >= today && i.useBy <= addDays(today, SOON_DAYS)).sort((a, b) => a.useBy!.localeCompare(b.useBy!));
export const pastDate = (i: KitchenItem, today: string): boolean => isAtHome(i) && i.useBy !== undefined && i.useBy < today;

export const removeItem = (k: Kitchen, ingredient: string): Kitchen => ({ ...k, items: k.items.filter((i) => i.ingredient !== ingredient) });
/** Undo for a removal. */
export const restoreItem = (k: Kitchen, item: KitchenItem): Kitchen => ({ ...k, items: [...k.items.filter((i) => i.ingredient !== item.ingredient), item] });

/** KIT-04. A finished item is no longer at home, so its staple tick goes too. */
export const setFinished = (k: Kitchen, ingredient: string, finished: boolean): Kitchen => ({
  ...k, staples: finished ? k.staples.filter((s) => s !== ingredient) : k.staples,
  items: k.items.map((i) => {
    if (i.ingredient !== ingredient) return i;
    if (finished) return { ...i, finished: true };
    return { ingredient }; // back at home, but the old amount no longer means anything
  }),
});

/** FBK-02: what was used up while cooking. */
export const useUp = (k: Kitchen, ingredients: readonly string[]): Kitchen => ingredients.reduce((x, id) => setFinished(x, id, true), k);

export const removeNote = (k: Kitchen, note: string): Kitchen => ({ ...k, notes: k.notes.filter((n) => n !== note) });
export const setStaples = (k: Kitchen, staples: readonly string[], list: IngredientList): Kitchen =>
  ({ ...k, staples: [...new Set(staples)].filter((id) => list.get(id)?.kind === "staple") });
