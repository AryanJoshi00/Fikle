import "server-only";
import type { Me } from "./app.ts";
import { recipeView } from "./views.ts";
import type { CookView } from "../ui/screens/cook.tsx";

/** What R7 needs for one dish. Undefined when there is nothing to cook: no such recipe, or the profile blocks it (SAF-03). */
export function cookView(id: string, m: Me, servings?: number, entry?: string): CookView | undefined {
  const v = recipeView(id, m, new Set());
  if (!v || v.blocked) return undefined;
  const n = servings ?? v.servings;
  return {
    id, name: v.name, serves: n, draft: v.draft, method: v.method, safetyNotes: v.safetyNotes, rating: v.rating, myNote: v.myNote, ...(entry ? { entry } : {}),
    ingredients: v.ingredients.map((l) => ({ amount: l.amounts[n - 1]!, name: l.name, note: [l.preparation, l.role === "essential" ? "" : l.role].filter(Boolean).join(", ") })),
  };
}
