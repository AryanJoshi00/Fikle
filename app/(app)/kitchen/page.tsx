import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { me } from "@/server/app";
import { foodOptions, nameOf } from "@/server/views";
import { TabTop } from "@/ui/navigation";
import { Dabba, LinkRow } from "@/ui/parts";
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
      <TabTop title="My kitchen" />
      <Link href="/kitchen/matches" className="relative mt-5 flex min-h-40 items-center overflow-hidden rounded-card bg-haldi p-5 transition-transform duration-100 active:scale-[0.98]">
        <Dabba className="absolute -top-6 -right-24 w-60" /><span className="relative max-w-[56%] text-title font-semibold">Find recipes with my ingredients</span>
      </Link>
      <LinkRow href="/kitchen/quick" icon="search">Just use a few ingredients</LinkRow>
      {!items.length && <div className="mt-8"><p className="text-title font-semibold">Your kitchen is empty</p><p className="mt-1 text-muted">Add what you have at home and we’ll show what you can cook.</p></div>}
      <KitchenList items={items} staples={kitchen.staples.map((id) => nameOf(m, id))} notes={kitchen.notes} foods={foodOptions(m)} />
    </>
  );
}
