import { mostUseful } from "@/domain/matching";
import type { Person } from "@/domain/person";
import { kitchenResults, suggestible } from "@/domain/ranking";
import type { Me } from "@/server/app";
import { matchCard, nameOf } from "@/server/views";
import { Empty, Section } from "@/ui/parts";
import { cardRow } from "@/ui/recipes";
import { MatchRow } from "./kitchen";

/** The three groups, used by K5 and K6. */
export function Matches({ m, person }: { m: Me; person: Person }) {
  const r = kitchenResults(person, m.x.catalogue);
  const groups = [["Make it now", "You have everything", r.make_it_now], ["Almost there", "1 or 2 things missing", r.almost_there], ["Needs shopping", "3 or more things missing", r.needs_shopping]] as const;
  const useful = mostUseful(suggestible(person, m.x.catalogue, "kitchen"), person.kitchen, person.safety, m.x.catalogue).map((id) => nameOf(m, id).toLowerCase());
  if (groups.every(([, , g]) => !g.length)) return <Empty title="No matches yet">{useful.length ? <p>These would open up the most recipes: {useful.join(", ")}.</p> : <p>Try adding more ingredients.</p>}</Empty>;
  return (
    <>
      <nav aria-label="Groups" className="mt-4 flex flex-wrap gap-2">{groups.map(([t, , g], i) => <a key={t} href={`#group-${i}`} className="inline-flex min-h-11 items-center gap-2 rounded-round bg-tint px-4 font-semibold text-accent">{t} <span className="font-normal">{g.length}</span></a>)}</nav>
      <p className="mt-3 text-small text-muted">Assumes basics like salt, oil and common spices.</p>
      {groups.map(([title, hint, g], i) => (
        <Section key={title} id={`group-${i}`} title={title}><p className="-mt-2 mb-4 text-muted">{hint}</p>{g.length ? <ul className="space-y-5">{g.map((c) => <li key={c.recipe.id} className={cardRow}><MatchRow card={matchCard(c, m)} /></li>)}</ul> : <p className="text-muted">None right now.</p>}</Section>
      ))}
    </>
  );
}
