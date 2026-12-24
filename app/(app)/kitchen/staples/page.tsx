import type { Metadata } from "next";
import { staplesToOffer } from "@/domain/person";
import { me } from "@/server/app";
import { Top } from "@/ui/navigation";
import { Staples } from "@/ui/screens/kitchen";
import { CatchUp } from "@/ui/catch-up";

export const metadata: Metadata = { title: "Staples" };
/** K2 */
export default async function StaplesPage() {
  const { x, d } = await me(), first = !d.staplesSeen;
  return (
    <>
      <Top title="Which staples do you keep?" {...(first ? {} : { back: "/kitchen" })} />
      <p className="my-4 text-muted">Tick what you nearly always have. We already assume basics like salt, oil and common spices.</p>
      <Staples options={staplesToOffer(d.person.safety, x.catalogue.ingredients).map((i) => ({ id: i.id, name: i.name }))} ticked={d.person.kitchen.staples} first={first} />
      <CatchUp />
    </>
  );
}
