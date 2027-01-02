import { suggestible, rank } from "@/domain/ranking";
import { pastDate, useSoon } from "@/domain/kitchen";
import type { Me } from "@/server/app";
import { card, dayText, nameOf } from "@/server/views";
import { Section, textLink } from "./parts";
import { CardStrip } from "./recipes";
import Link from "next/link";

const listed = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
/** KIT-17: food with a date the person gave, and dishes that use it. Nothing is ever guessed from the food itself. */
export function UseSoon({ m, short = false }: { m: Me; short?: boolean }) {
  const { person } = m.d, { day } = m.x.clock, soon = useSoon(person.kitchen, day), past = person.kitchen.items.filter((i) => pastDate(i, day));
  const ids = new Set(soon.map((i) => i.ingredient)), name = (id: string) => nameOf(m, id).toLowerCase();
  const uses = (have: string[]) => have.filter((id) => ids.has(id));
  const dishes = ids.size ? rank(suggestible(person, m.x.catalogue, "kitchen"), person, m.x.catalogue).filter((x) => uses(x.match.have).length)
    .sort((a, b) => uses(b.match.have).length - uses(a.match.have).length || a.match.missing.length - b.match.missing.length).slice(0, 6) : [];
  const byDate = [...new Set(soon.map((i) => i.useBy!))].map((on) => `${listed(soon.filter((i) => i.useBy === on).map((i) => name(i.ingredient)))} to use ${on === day ? "today" : `by ${dayText(on)}`}`);
  if (!soon.length && (short || !past.length)) return null;
  return (
    <Section title="Use these soon" id="use-soon" action={short && <Link href="/kitchen" className={textLink}>My kitchen</Link>}>
      {soon.length > 0 && <p className="mb-3">You have {byDate.join(", then ")}.{dishes.length ? " Here are some dishes you can make." : " We don’t have a dish for that yet."}</p>}
      {dishes.length > 0 && <CardStrip cards={dishes.map((x) => card(x.recipe, m, { reason: x.match.missing.length ? `${x.match.missing.length} more to buy` : "You have everything" }))} />}
      {!short && past.length > 0 && <p className="mt-3 rounded-card bg-haldi-soft p-4">Past the date you set: {listed(past.map((i) => name(i.ingredient)))}. Check before you use {past.length === 1 ? "it" : "them"}, and throw away anything that isn’t safe.</p>}
    </Section>
  );
}
