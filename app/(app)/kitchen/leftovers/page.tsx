import type { Metadata } from "next";
import Link from "next/link";
import { LEFTOVER_FOOD, ideasFor, leftoversFor, useLeftovers } from "@/domain/leftovers";
import { assess } from "@/domain/safety";
import { me } from "@/server/app";
import { card, pictureOf } from "@/server/views";
import { Top } from "@/ui/navigation";
import { ButtonLink, Notice, Photo, Section, Tag } from "@/ui/parts";
import { CardList } from "@/ui/recipes";
import { LeftoverPick } from "@/ui/screens/leftovers";
import { CatchUp } from "@/ui/catch-up";

export const metadata: Metadata = { title: "Use my leftovers" };
const DAYS = 3;
/** K7 (KIT-18). What was ticked travels in the address, like on K6. */
export default async function Leftovers({ searchParams }: PageProps<"/kitchen/leftovers">) {
  const m = await me(), { x, d } = m, c = x.catalogue, offered = leftoversFor(d.person, c), asked = String((await searchParams)["with"] ?? "").split(",");
  const have = offered.filter((l) => asked.includes(l)), found = useLeftovers(have, d.person, c);
  const recent = Object.entries(d.person.activity.cooked).filter(([, at]) => x.clock.now - at < DAYS * 86_400_000).sort((a, b) => b[1] - a[1])
    .flatMap(([id, at]) => { const r = c.recipes.find((y) => y.id === id); return r && assess(r, d.person.safety, c.ingredients).status !== "blocked" ? [{ r, old: x.clock.now - at }] : []; }).slice(0, 4);
  return (
    <>
      <Top title="Use my leftovers" back="/kitchen" />
      <div className="mt-3"><LeftoverPick options={offered.map((l) => ({ id: l, name: LEFTOVER_FOOD[l].name }))} chosen={have} /></div>
      {have.length > 0 && <>
        <Section title="Keep it safe"><Notice icon="shield"><ul className="space-y-2">{have.map((l) => <li key={l}><strong>{LEFTOVER_FOOD[l].name}.</strong> {LEFTOVER_FOOD[l].keep}</li>)}</ul><p>If it has been out for longer, or smells or looks wrong, throw it away.</p></Notice></Section>
        {have.some((l) => ideasFor(l, d.person, c).length) && <Section title="Quick ideas"><ul className="list-disc space-y-2 pl-5 marker:text-accent">{have.flatMap((l) => ideasFor(l, d.person, c).map((t) => <li key={t}>{t}</li>))}</ul></Section>}
        <Section title="Recipes that use it">{found.length ? <CardList cards={found.map((f) => card(f.recipe, m, { reason: f.uses[0]!.how }))} />
          : <div><p className="text-muted">None of the recipes that fit you use {have.length > 1 ? "these" : "this"} yet.</p><ButtonLink look="second" className="mt-3" href="/kitchen/quick">Search by ingredient instead</ButtonLink></div>}</Section></>}
      {recent.length > 0 && <Section title={`Cooked in the last ${DAYS} days`}><ul>{recent.map(({ r, old }) => { const left = r.leaves.filter((l) => old < LEFTOVER_FOOD[l].days * 86_400_000 && offered.includes(l) && !have.includes(l)); return (
        <li key={r.id} className="flex items-start gap-3 border-b border-line py-3 last:border-0"><Photo of={pictureOf(r)} zoom width="3.5rem" className="size-14 rounded-round" />
          <div className="min-w-0 flex-1"><Link href={`/recipe/${r.id}`} prefetch={false} className="font-semibold underline underline-offset-4">{r.name}</Link><p className="text-small text-muted">{r.storage}</p>
            {left.length > 0 && <ButtonLink look="second" replace scroll={false} className="mt-2" href={`/kitchen/leftovers?with=${[...have, ...left].join(",")}`}>{`Use what’s left: ${left.map((l) => LEFTOVER_FOOD[l].name.toLowerCase()).join(", ")}`}</ButtonLink>}</div>{r.status === "draft" && <Tag>Draft</Tag>}</li>); })}</ul></Section>}
      <CatchUp />
    </>
  );
}
