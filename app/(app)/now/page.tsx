import { createHash } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { mealForHour } from "@/domain/home";
import { nowDeck, NOW_MEALS, NOW_USES, type NowMeal, type NowUse } from "@/domain/now";
import { suggestible } from "@/domain/ranking";
import { me } from "@/server/app";
import { pictureOf, swipeCards } from "@/server/views";
import { Icon } from "@/ui/icons";
import { Top } from "@/ui/navigation";
import { ButtonLink, Empty, Photo, Tag } from "@/ui/parts";
import { Deck } from "@/ui/screens/now";

export const metadata: Metadata = { title: "Find something to eat" };
const MEAL: Record<NowMeal, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snacks" };
const USE: Record<NowUse, string> = { have: "Use ingredients I already have", few: "I’m okay buying a few additional ingredients", any: "Show me anything" };
const dishes = (n: number) => `${n} dish${n === 1 ? "" : "es"}`;

/** N1 and N2: two questions, then N3: one dish at a time. The answers live in the address, so Back changes them. */
export default async function Now({ searchParams }: PageProps<"/now">) {
  const m = await me(), { x, d } = m, p = await searchParams;
  const meal = NOW_MEALS.find((v) => v === p["meal"]), use = NOW_USES.find((v) => v === p["use"]);
  const deck = (a: NowMeal, b: NowUse, again = false) => nowDeck(d.person, x.catalogue, x.clock, a, b, again);
  if (!meal) {
    const around = x.clock.hour >= 16 && x.clock.hour < 18 ? "snack" : mealForHour(x.clock.hour), used = new Set<string>(), any = suggestible(d.person, x.catalogue, "home");
    return (
      <>
        <Top title="Find something to eat" back="/" />
        <h2 className="mt-4 text-heading font-semibold">What meal are we sorting out?</h2>
        <ul className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-3">{NOW_MEALS.map((v) => {
          const r = deck(v, "any", true).dishes.map((y) => y.recipe).find((y) => !used.has(y.id)) ?? any[0]; if (r) used.add(r.id);
          return <li key={v}><Link href={`/now?meal=${v}`} className="block h-full rounded-card bg-tint p-3 transition-transform duration-100 active:scale-[0.98]">{r && <Photo of={pictureOf(r)} zoom eager width="12rem" className="mx-auto aspect-square w-full max-w-40 rounded-round" />}<span className="mt-3 flex flex-wrap items-center justify-center gap-2 text-title font-semibold">{MEAL[v]}{v === around && <Tag tone="haldi">About now</Tag>}</span></Link></li>;
        })}</ul>
      </>
    );
  }
  if (!use) {
    const HINT: Record<NowUse, (n: number) => string> = {
      have: (n) => (n ? `${dishes(n)} you can make right away` : "Nothing yet. Add more of what you have to your kitchen"), few: (n) => (n ? `${dishes(n)} needing 3 or fewer extra things` : "No dishes this close yet"), any: (n) => (n ? `${dishes(n)} that fit you` : "No dishes left for now"),
    };
    return (
      <>
        <Top title={MEAL[meal]} back="/now" />
        <h2 className="mt-4 text-heading font-semibold">What should we use?</h2>
        <ul className="mt-5 space-y-3">{NOW_USES.map((v) => (
          <li key={v}><Link href={`/now?meal=${meal}&use=${v}`} className="flex min-h-20 items-center gap-4 rounded-card bg-tint p-4 transition-transform duration-100 active:scale-[0.98]">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-round bg-accent text-on-accent"><Icon name={({ have: "kitchen", few: "list", any: "shuffle" } as const)[v]} /></span>
            <span className="min-w-0 flex-1"><span className="block text-title font-semibold">{USE[v]}</span><span className="block text-small">{HINT[v](deck(meal, v).dishes.length)}</span></span><Icon name="next" className="size-5" /></Link></li>))}</ul>
      </>
    );
  }
  const again = Math.min(99, Math.max(0, Math.floor(Number(p["again"]) || 0))), found = deck(meal, use, again > 0), here = `/now?meal=${meal}&use=${use}`;
  const title = `${MEAL[meal]} ideas`, more = `${here}&again=${again + 1}`;
  if (!found.dishes.length && !found.passed) {
    const wider = use === "have" ? "few" : "any";
    return (
      <>
        <Top title={title} back={`/now?meal=${meal}`} />
        {use === "any" ? <Empty title={x.catalogue.recipes.length ? "Nothing left to show for now" : "No recipes have been published yet"} action={<ButtonLink href="/discover">Explore recipes</ButtonLink>}>{x.catalogue.recipes.length ? "Dishes you made or passed on come back after a few days." : "Please come back soon."}</Empty>
          : <Empty title={use === "have" ? "Nothing you can make with just your kitchen" : "Nothing this close to your kitchen yet"} action={<><ButtonLink href={`/now?meal=${meal}&use=${wider}`}>{wider === "few" ? "Allow a few extra" : "Show me anything"}</ButtonLink><ButtonLink look="second" href="/kitchen">Add to my kitchen</ButtonLink></>}>Add more of what you have at home, or let us suggest dishes that need some shopping.</Empty>}
      </>
    );
  }
  // What was swiped is remembered while the app is open, but only for the same person, day, answers and food profile.
  const stamp = createHash("sha256").update(JSON.stringify([x.accountId, x.clock.day, d.person.safety, meal, use, again])).digest("hex").slice(0, 16);
  return <Deck key={stamp} stamp={stamp} title={title} back={`/now?meal=${meal}`} again={more} cards={swipeCards(found.dishes, m)} />;
}
