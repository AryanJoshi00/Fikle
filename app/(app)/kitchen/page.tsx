import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { me } from "@/server/app";
import { foodOptions, nameOf } from "@/server/views";
import { ButtonLink, Empty } from "@/ui/parts";
import { KitchenList, type Item } from "@/ui/screens/kitchen";

export const metadata: Metadata = { title: "My kitchen" };
/** K1 */
export default async function Kitchen() {
  const m = await me(), { kitchen } = m.d.person, list = m.x.catalogue.ingredients;
  if (!m.d.staplesSeen) redirect("/kitchen/staples"); // KIT-05
  const order = [...new Set(list.all().map((i) => i.category))];
  const items: Item[] = kitchen.items.map((i) => ({
    id: i.ingredient, name: nameOf(m, i.ingredient), category: list.get(i.ingredient)?.category ?? "Other", finished: i.finished ?? false,
    ...(i.quantity === undefined ? {} : { quantity: i.quantity }), ...(i.unit ? { unit: i.unit } : {}),
  })).sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.name.localeCompare(b.name, "en"));
  return (
    <>
      <header className="pt-4"><h1 className="text-heading font-semibold">My kitchen</h1></header>
      <ButtonLink href="/kitchen/matches" wide className="mt-4 min-h-14">Find recipes with my ingredients</ButtonLink>
      <ButtonLink href="/kitchen/quick" look="quiet" wide>Just use a few ingredients</ButtonLink>
      {!items.length && <Empty title="Your kitchen is empty">Add what you have at home and we’ll show what you can cook.</Empty>}
      <KitchenList items={items} staples={kitchen.staples.map((id) => nameOf(m, id))} notes={kitchen.notes} foods={foodOptions(m)} />
    </>
  );
}
