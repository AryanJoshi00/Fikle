import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MAX_SERVINGS } from "@/domain/servings";
import { me } from "@/server/app";
import { recipeView } from "@/server/views";
import { BlockedScreen } from "@/ui/screens/blocked";
import { CookScreen } from "@/ui/screens/cook";

export const metadata: Metadata = { title: "Cook step by step" };
/** R7. A recipe the profile blocks shows the same screen as R2, with no steps (SAF-03). */
export default async function CookPage({ params, searchParams }: PageProps<"/recipe/[id]/cook">) {
  const { id } = await params, { serves } = await searchParams, v = recipeView(id, await me(), new Set());
  if (!v) notFound();
  if (v.blocked) return <BlockedScreen v={v} />;
  const asked = Number(serves), n = Number.isInteger(asked) && asked >= 1 && asked <= MAX_SERVINGS ? asked : v.servings;
  return <CookScreen key={id} v={{ id, name: v.name, serves: n, draft: v.draft, method: v.method, safetyNotes: v.safetyNotes, rating: v.rating, couldUseUp: v.couldUseUp,
    ingredients: v.ingredients.map((l) => ({ amount: l.amounts[n - 1]!, name: l.name, note: [l.preparation, l.role === "essential" ? "" : l.role].filter(Boolean).join(", ") })) }} />;
}
