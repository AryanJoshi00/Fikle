import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { pastDate, useSoon } from "@/domain/kitchen";
import { me } from "@/server/app";
import { dayText, foodOptions, nameOf } from "@/server/views";
import { TabTop } from "@/ui/navigation";
import { Dabba, LinkRow, Notice, textLink } from "@/ui/parts";
import { UseSoon } from "@/ui/use-soon";
import { KitchenList, type Item } from "@/ui/screens/kitchen";

export const metadata: Metadata = { title: "My kitchen" };
/** K1 */
export default async function Kitchen() {
  const m = await me(), { kitchen } = m.d.person, list = m.x.catalogue.ingredients;
  if (!m.d.staplesSeen) redirect("/kitchen/staples"); // KIT-05
  const order = [...new Set(list.all().map((i) => i.category))];
  const day = m.x.clock.day, soon = new Set(useSoon(kitchen, day).map((i) => i.ingredient));
  const items: Item[] = kitchen.items.map((i) => ({
    id: i.ingredient, name: nameOf(m, i.ingredient), category: list.get(i.ingredient)?.category ?? "Other", finished: i.finished ?? false,
    ...(i.quantity === undefined ? {} : { quantity: i.quantity }), ...(i.unit ? { unit: i.unit } : {}),
    ...(i.useBy ? { useBy: i.useBy, useByText: pastDate(i, day) ? "Past its date" : i.useBy === day ? "Use today" : `By ${dayText(i.useBy)}`, ...(pastDate(i, day) ? { due: "past" as const } : soon.has(i.ingredient) ? { due: "soon" as const } : {}) } : {}),
  })).sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.name.localeCompare(b.name, "en"));
  return (
    <>
      <TabTop title="My kitchen" />
      <Link href="/kitchen/matches" className="relative mt-5 flex min-h-40 items-center overflow-hidden rounded-card bg-haldi p-5 transition-transform duration-100 active:scale-[0.98]">
        <Dabba className="absolute -top-6 -right-24 w-60" /><span className="relative max-w-[56%] text-title font-semibold">Find recipes with my ingredients</span>
      </Link>
      <div className="mt-2"><LinkRow href="/kitchen/leftovers" icon="again">Use my leftovers</LinkRow><LinkRow href="/kitchen/quick" icon="search">Just use a few ingredients</LinkRow></div>
      <UseSoon m={m} />
      {!m.d.spicesSeen && <div className="mt-5"><Notice><p>You can now tick the whole spices you keep, such as cloves and dried red chilli. Without them, many dishes look as if something is missing.</p><Link href="/kitchen/staples" className={textLink}>Tick my spices</Link></Notice></div>}
      {!items.length && <div className="mt-8"><p className="text-title font-semibold">Your kitchen is empty</p><p className="mt-1 text-muted">Add what you have at home and we’ll show what you can cook.</p></div>}
      <KitchenList items={items} staples={kitchen.staples.map((id) => nameOf(m, id))} notes={kitchen.notes} foods={foodOptions(m)} />
    </>
  );
}
