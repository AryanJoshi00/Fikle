import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { weekStart } from "@/domain/dates";
import { me } from "@/server/app";
import { asAccount } from "@/server/db";
import { shoppingList } from "@/server/service";
import { recipeView } from "@/server/views";
import { Seen, Top } from "@/ui/navigation";
import { ButtonLink, Notice } from "@/ui/parts";
import { RecipeScreen } from "@/ui/screens/recipe";
import { RemoveSaved } from "@/ui/screens/remove-saved";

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
  if (v.blocked) {
    return (
      <>
        <Top title={v.name} back="/" />
        <div className="mt-6 space-y-4">
          <Notice icon="shield"><h2 className="font-semibold">This recipe doesn’t fit your profile</h2><ul className="space-y-1">{v.reasons.map((r) => <li key={r}>{r}</li>)}</ul></Notice>
          <ButtonLink href="/profile" wide>Review my profile</ButtonLink><ButtonLink href="/discover?show=all" look="second" wide>See recipes that fit</ButtonLink>
          {v.saved && <RemoveSaved id={v.id} name={v.name} />}
        </div>
      </>
    );
  }
  return <><RecipeScreen key={id} v={v} /><Seen kind="opened" recipes={[id]} /></>;
}
