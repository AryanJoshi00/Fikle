import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { weekStart } from "@/domain/dates";
import { me } from "@/server/app";
import { asAccount } from "@/server/db";
import { shoppingList } from "@/server/service";
import { recipeView } from "@/server/views";
import { Seen } from "@/ui/navigation";
import { BlockedScreen } from "@/ui/screens/blocked";
import { RecipeScreen } from "@/ui/screens/recipe";

export async function generateMetadata({ params }: PageProps<"/recipe/[id]">): Promise<Metadata> {
  const { id } = await params, m = await me();
  return { title: m.x.catalogue.recipes.find((r) => r.id === id)?.name ?? "Recipe" };
}
/** R1, or R2 when the profile blocks it. */
export default async function RecipePage({ params }: PageProps<"/recipe/[id]">) {
  const { id } = await params, m = await me(), { x, d } = m;
  const name = x.catalogue.recipes.find((r) => r.id === id)?.name;
  if (!name) notFound();
  const { list } = await asAccount(x.db, x.accountId, (q) => shoppingList(q, x, d, weekStart(x.clock.day)));
  const onList = new Set([...list.main.flatMap((g) => g.items), ...list.pleaseCheck].filter((i) => i.recipes.includes(name)).map((i) => i.ingredient));
  const v = recipeView(id, m, onList);
  if (!v) notFound();
  if (v.blocked) return <BlockedScreen v={v} />;
  return <><RecipeScreen key={id} v={v} /><Seen kind="opened" recipes={[id]} /></>;
}
