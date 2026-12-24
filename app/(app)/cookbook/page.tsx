import type { Metadata } from "next";
import Link from "next/link";
import { assess, equipmentNote } from "@/domain/safety";
import { me } from "@/server/app";
import { card } from "@/server/views";
import { Icon } from "@/ui/icons";
import { ButtonLink, Empty } from "@/ui/parts";
import { Cookbook, type Saved } from "@/ui/screens/cookbook";
import { CatchUp } from "@/ui/catch-up";

export const metadata: Metadata = { title: "Cookbook" };
export default async function CookbookPage() {
  const m = await me(), { x, d } = m;
  const saved = d.person.activity.saved.flatMap((id): Saved[] => {
    const r = x.catalogue.recipes.find((y) => y.id === id);
    if (!r) return [];
    const a = assess(r, d.person.safety, x.catalogue.ingredients);
    return [a.status === "blocked" ? { blocked: true, id, name: r.name } : { blocked: false, card: card(r, m, { note: equipmentNote(a) }) }];
  });
  return (
    <>
      <header className="pt-4"><h1 className="text-heading font-semibold">Cookbook</h1></header>
      {Object.keys(d.person.activity.cooked).length > 0 && <Link href="/cookbook/cooked" className="mt-2 flex min-h-12 items-center justify-between border-b border-line py-2">Recipes you’ve cooked<Icon name="next" className="size-5" /></Link>}
      {saved.length ? <Cookbook saved={saved} /> : <Empty title="No saved recipes yet" action={<ButtonLink href="/discover">Find something to cook</ButtonLink>}>Tap the bookmark on any recipe to keep it here.</Empty>}
      <CatchUp />
    </>
  );
}
