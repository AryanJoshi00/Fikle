import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { similarTo } from "@/domain/similar";
import { assess } from "@/domain/safety";
import { me } from "@/server/app";
import { rankedCard } from "@/server/views";
import { Seen, Top } from "@/ui/navigation";
import { ButtonLink, Empty } from "@/ui/parts";
import { CardList } from "@/ui/recipes";

export const metadata: Metadata = { title: "Something similar" };
/** R8 (DIS-15) */
export default async function Similar({ params }: PageProps<"/recipe/[id]/similar">) {
  const { id } = await params, m = await me(), { x, d } = m, r = x.catalogue.recipes.find((y) => y.id === id);
  if (!r || assess(r, d.person.safety, x.catalogue.ingredients).status === "blocked") notFound();
  const found = similarTo(r, d.person, x.catalogue);
  return (
    <>
      <Top title={`Like ${r.name}`} back={`/recipe/${id}`} />
      <div className="mt-4">{found.length ? <><h2 className="sr-only">Similar recipes</h2><CardList cards={found.map((f) => rankedCard(f, m))} /></> : <Empty title="Nothing quite like it yet" action={<ButtonLink href="/discover">Explore recipes</ButtonLink>}>Have a look around Discover instead.</Empty>}</div>
      <Seen kind="shown" recipes={found.map((f) => f.recipe.id)} />
    </>
  );
}
