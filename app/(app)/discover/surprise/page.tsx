import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { surpriseMe } from "@/domain/home";
import { rank, suggestible } from "@/domain/ranking";
import { me } from "@/server/app";
import { rankedCard } from "@/server/views";
import { Seen, Top } from "@/ui/navigation";
import { ButtonLink, Empty } from "@/ui/parts";
import { RecipeCard } from "@/ui/recipes";

export const metadata: Metadata = { title: "Surprise me" };
/** D5. The idea and those already offered travel in the address, so saving or reloading never swaps it (DIS-09). */
export default async function Surprise({ searchParams }: PageProps<"/discover/surprise">) {
  const m = await me(), { x, d } = m, params = await searchParams;
  const seen = String(params["seen"] ?? "").split(",").filter((id) => x.catalogue.recipes.some((r) => r.id === id));
  const picked = suggestible(d.person, x.catalogue, "surprise").find((r) => r.id === params["pick"]);
  if (!picked) {
    const s = surpriseMe(d.person, x.catalogue, x.clock.now, seen);
    if (!s) return <><Top title="Surprise me" back="/discover" /><Empty title="Nothing left to suggest this week" action={<ButtonLink href="/discover?show=all">See all recipes</ButtonLink>}>Recipes you cooked or hid come back after 7 days.</Empty></>;
    const id = s.pick.recipe.id;
    redirect(`/discover/surprise?pick=${id}&seen=${(s.seenAll ? [id] : [...seen, id]).join(",")}${s.seenAll && seen.length ? "&again=1" : ""}`);
  }
  const [shown] = rank([picked], d.person, x.catalogue);
  return (
    <>
      <Top title="Surprise me" back="/discover" />
      <div className="mt-2">{params["again"] && <p role="status" className="mb-3 text-muted">You’ve seen every idea, so we’re starting again.</p>}<h2 className="sr-only">Your surprise</h2><RecipeCard key={picked.id} card={rankedCard(shown!, m)} look="lead" /></div>
      <div className="mt-6 space-y-2.5"><ButtonLink wide href={`/recipe/${picked.id}`} prefetch={false}>See the recipe</ButtonLink><ButtonLink wide look="second" icon="shuffle" replace scroll={false} prefetch={false} href={`/discover/surprise?seen=${seen.join(",")}`}>Try another</ButtonLink></div>
      <Seen kind="shown" recipes={[picked.id]} />
    </>
  );
}
