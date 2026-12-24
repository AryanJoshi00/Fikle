import type { Metadata } from "next";
import { assess, equipmentNote } from "@/domain/safety";
import { me } from "@/server/app";
import { card } from "@/server/views";
import { TabTop } from "@/ui/navigation";
import { ButtonLink, Empty, LinkRow } from "@/ui/parts";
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
      <TabTop title="Cookbook" />
      {Object.keys(d.person.activity.cooked).length > 0 && <div className="mt-3"><LinkRow href="/cookbook/cooked" icon="check">Recipes you’ve cooked</LinkRow></div>}
      {saved.length ? <Cookbook saved={saved} /> : <Empty title="No saved recipes yet" action={<ButtonLink href="/discover">Find something to cook</ButtonLink>}>Tap the bookmark on any recipe to keep it here.</Empty>}
      <CatchUp />
    </>
  );
}
