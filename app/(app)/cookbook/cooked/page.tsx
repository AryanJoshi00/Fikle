import type { Metadata } from "next";
import Link from "next/link";
import { assess } from "@/domain/safety";
import { dayOf, me } from "@/server/app";
import { card, dateText } from "@/server/views";
import { Top } from "@/ui/navigation";
import { ButtonLink, Empty } from "@/ui/parts";
import { cardGrid, cardRow, RecipeCard } from "@/ui/recipes";

export const metadata: Metadata = { title: "Recipes you’ve cooked" };
const SAID = { loved: "You loved it", liked: "You liked it", okay: "You said okay", not_liked: "You didn’t like it" } as const;
/** C2: each recipe once, with the last time it was cooked. */
export default async function Cooked() {
  const m = await me(), { x, d } = m, day = await dayOf();
  const cooked = Object.entries(d.person.activity.cooked).sort((a, b) => b[1] - a[1]).flatMap(([id, at]) => {
    const r = x.catalogue.recipes.find((y) => y.id === id), rating = d.person.activity.ratings[id];
    if (!r) return [];
    const note = [day(at) === x.clock.day ? "Cooked today" : `Cooked ${dateText(day(at))}`, rating && SAID[rating]].filter(Boolean).join(" · ");
    return [{ id, name: r.name, note, blocked: assess(r, d.person.safety, x.catalogue.ingredients).status === "blocked", card: card(r, m, { note }) }];
  });
  return (
    <>
      <Top title="Recipes you’ve cooked" back="/cookbook" />
      {cooked.length ? <><h2 className="sr-only">Cooked recipes</h2><ul className={`mt-4 ${cardGrid}`}>{cooked.map((c) => (c.blocked
        ? <li key={c.id} className={cardRow}><Link prefetch={false} href={`/recipe/${c.id}`} className="font-semibold text-muted underline underline-offset-4">{c.name}</Link><p className="text-small">{c.note}. Unavailable: doesn’t fit your profile</p></li>
        : <li key={c.id} className={cardRow}><RecipeCard card={c.card} /></li>))}</ul></>
        : <Empty title="Nothing cooked yet" action={<ButtonLink href="/discover">Find something to cook</ButtonLink>}>Tap “I cooked this” on a recipe and it will be listed here.</Empty>}
    </>
  );
}
