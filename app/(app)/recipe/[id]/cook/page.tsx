import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MAX_SERVINGS } from "@/domain/servings";
import { me } from "@/server/app";
import { cookView } from "@/server/cook-view";
import { recipeView } from "@/server/views";
import { BlockedScreen } from "@/ui/screens/blocked";
import { CookScreen } from "@/ui/screens/cook";

export async function generateMetadata({ params }: PageProps<"/recipe/[id]/cook">): Promise<Metadata> {
  const { id } = await params, { x } = await me();
  return { title: x.catalogue.recipes.some((r) => r.id === id) ? "Cook step by step" : "Page not found" };
}
/** R7. A recipe the profile blocks shows the same screen as R2, with no steps (SAF-03). */
export default async function CookPage({ params, searchParams }: PageProps<"/recipe/[id]/cook">) {
  const { id } = await params, { serves } = await searchParams, m = await me(), v = recipeView(id, m, new Set());
  if (!v) notFound();
  if (v.blocked) return <BlockedScreen v={v} />;
  const asked = Number(serves), n = Number.isInteger(asked) && asked >= 1 && asked <= MAX_SERVINGS ? asked : v.servings;
  return <CookScreen key={id} dishes={[cookView(id, m, n)!]} back={`/recipe/${id}`} />;
}
