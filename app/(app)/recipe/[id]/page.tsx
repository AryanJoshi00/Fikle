import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { me } from "@/server/app";
import { asAccount } from "@/server/db";
import { onThisWeeksList } from "@/server/service";
import { recipeView } from "@/server/views";
import { Seen } from "@/ui/navigation";
import { BlockedScreen } from "@/ui/screens/blocked";
import { RecipeScreen } from "@/ui/screens/recipe";

export async function generateMetadata({ params }: PageProps<"/recipe/[id]">): Promise<Metadata> {
  const { id } = await params, m = await me();
  return { title: m.x.catalogue.recipes.find((r) => r.id === id)?.name ?? "Page not found" };
}
/** R1, or R2 when the profile blocks it. */
export default async function RecipePage({ params }: PageProps<"/recipe/[id]">) {
  const { id } = await params, m = await me(), { x, d } = m;
  const name = x.catalogue.recipes.find((r) => r.id === id)?.name;
  if (!name) notFound();
  const onList = await asAccount(x.db, x.accountId, (q) => onThisWeeksList(q, x, d));
  const v = recipeView(id, m, onList(name));
  if (!v) notFound();
  if (v.blocked) return <BlockedScreen v={v} />;
  return <><RecipeScreen key={id} v={v} /><Seen kind="opened" recipes={[id]} /></>;
}
