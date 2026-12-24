import type { Metadata } from "next";
import { me } from "@/server/app";
import { Top } from "@/ui/navigation";
import { Empty } from "@/ui/parts";
import { HiddenList } from "@/ui/screens/settings";

export const metadata: Metadata = { title: "Hidden recipes" };
/** M3 */
export default async function Hidden() {
  const { x, d } = await me(), hidden = x.catalogue.recipes.filter((r) => d.person.activity.neverRecommend.includes(r.id)).map((r) => ({ id: r.id, name: r.name }));
  return <><Top title="Hidden recipes" back="/profile" />{hidden.length ? <HiddenList recipes={hidden} /> : <Empty title="No hidden recipes">Recipes you mark “Never recommend” are listed here.</Empty>}</>;
}
