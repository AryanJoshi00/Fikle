import type { ReactNode } from "react";
import { mostUseful } from "@/domain/matching";
import type { Person } from "@/domain/person";
import { kitchenResults, suggestible } from "@/domain/ranking";
import type { Me } from "@/server/app";
import type { OnList } from "@/server/service";
import { matchCard, nameOf } from "@/server/views";
import { JumpLink } from "@/ui/navigation";
import { Empty, Section } from "@/ui/parts";
import { cardGrid, cardRow } from "@/ui/recipes";
import { MatchRow } from "./kitchen";

/** The three groups, used by K5 and K6. */
export function Matches({ m, person, onList, action }: { m: Me; person: Person; /** What each recipe already has on this week's shopping list. */ onList: OnList; /** What to do when there are none. */ action?: ReactNode }) {
  const r = kitchenResults(person, m.x.catalogue);
  const groups = [["Make it now", "You have everything", r.make_it_now], ["Almost there", "1 or 2 things missing", r.almost_there], ["Needs shopping", "3 or more things missing", r.needs_shopping]] as const;
  const useful = mostUseful(suggestible(person, m.x.catalogue, "kitchen"), person.kitchen, person.safety, m.x.catalogue).map((id) => nameOf(m, id).toLowerCase());
  if (groups.every(([, , g]) => !g.length)) return <Empty title="No matches yet" action={action}>{useful.length ? <p>These would open up the most recipes: {useful.join(", ")}.</p> : <p>Try adding more ingredients.</p>}</Empty>;
  return (
    <>
      <nav aria-label="Groups" className="mt-4 flex flex-wrap gap-2">{groups.map(([t, , g], i) => <JumpLink key={t} to={`group-${i}`} className="inline-flex min-h-11 items-center gap-2 rounded-round bg-tint px-4 font-semibold text-accent">{t} <span className="font-normal">{g.length}</span></JumpLink>)}</nav>
      <p className="mt-3 text-small text-muted">Assumes basics like salt, oil and common spices.</p>
      {groups.map(([title, hint, g], i) => (
        <Section key={title} id={`group-${i}`} title={title}><p className="-mt-2 mb-4 text-muted">{hint}</p>{g.length ? <ul className={cardGrid}>{g.map((c) => <li key={c.recipe.id} className={cardRow}><MatchRow card={matchCard(c, m, onList)} /></li>)}</ul> : <p className="text-muted">None right now.</p>}</Section>
      ))}
    </>
  );
}
