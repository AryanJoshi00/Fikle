import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { buildHome, mealForHour } from "@/domain/home";
import { assess } from "@/domain/safety";
import { isOnline, me } from "@/server/app";
import { asAccount } from "@/server/db";
import { saveHomeOrder } from "@/server/store";
import { aheadCards, card, pictureOf, rankedCard, shortDay } from "@/server/views";
import { Icon } from "@/ui/icons";
import { Seen, TabTop } from "@/ui/navigation";
import { ButtonLink, cx, Empty, Notice, Photo, Section, textLink, type Picture } from "@/ui/parts";
import { CardList, CardStrip, RecipeCard } from "@/ui/recipes";
import { StartAhead } from "@/ui/start-ahead";
import { UseSoon } from "@/ui/use-soon";

export const metadata: Metadata = { title: { absolute: "Home | Fickle" } };
const GREETING = { breakfast: "Good morning", lunch: "Good afternoon", dinner: "Good evening" };

const press = "transition-transform duration-100 active:scale-[0.98]";
/** HOM-01: the three ways in. The first is the largest, because it is what most people open Fickle for. */
function Start({ fan, explore, today }: { fan: Picture[]; explore: Picture[]; today: string }) {
  return (
    <nav aria-label="What would you like to do?" className="mt-5 grid grid-cols-2 gap-3">
      <Link href="/now" className={cx("@container relative col-span-2 flex min-h-60 flex-col justify-between overflow-hidden rounded-sheet bg-accent p-5 text-on-accent", press)}>
        <span className="relative z-1 block @2xs:max-w-[58%]"><span className="block text-display font-semibold">Find something to eat right now</span><span className="mt-2 block">Two quick questions, then swipe</span></span>
        <span aria-hidden="true" className="hidden @2xs:block">{fan.map((p, i) => <Photo key={p.art} of={p} eager width="10rem" className={cx("absolute! aspect-[3/4] w-32 rounded-card border-4 border-surface shadow-raised sm:w-36", ["-right-14 bottom-2 rotate-[22deg]", "-right-3 -bottom-2 rotate-[9deg]", "right-10 -bottom-6 -rotate-6"][i])} />)}</span>
        <span aria-hidden="true" className="relative z-1 mt-4 flex size-12 items-center justify-center rounded-round bg-haldi text-ink"><Icon name="next" /></span>
      </Link>
      <Link href="/plan/week" className={cx("relative flex min-h-40 overflow-hidden rounded-card bg-haldi p-4 narrow:col-span-2", press)}><Leaf date={today} /><span className="relative"><span className="block text-title font-semibold">Plan my week</span><span className="block max-w-[9ch] text-small">Meals and shopping</span></span></Link>
      <Link href="/discover" className={cx("relative flex min-h-40 overflow-hidden rounded-card bg-tint p-4 narrow:col-span-2", press)}>
        <span aria-hidden="true">{explore.map((p, i) => <Photo key={p.art} of={p} zoom width="6rem" className={cx("absolute! size-20 rounded-round border-4 border-surface", ["-right-3 bottom-7", "right-9 -bottom-5"][i])} />)}</span>
        <span className="relative"><span className="block text-title font-semibold">Explore</span><span className="block text-small">Browse every dish</span></span></Link>
    </nav>
  );
}
/** A tear-off calendar, open at today. */
const Leaf = ({ date }: { date: string }) => (
  <span aria-hidden="true" className="absolute -right-2 -bottom-3 w-24 rotate-6 overflow-hidden rounded-control bg-surface text-center shadow-raised">
    <span className="block bg-accent py-1 text-small font-semibold text-on-accent">{shortDay(date)}</span><span className="block pt-1 pb-4 text-display font-semibold">{Number(date.slice(-2))}</span>
  </span>
);

/** H1 */
export default async function Home() {
  const m = await me(), { x, d, account } = m;
  const home = buildHome(d.person, x.catalogue, x.clock, d.homeOrder);
  // The order stays the same all day (HOM-06), so it is kept.
  if (JSON.stringify(home.dayOrder) !== JSON.stringify(d.homeOrder)) after(() => asAccount(x.db, x.accountId, (q) => saveHomeOrder(q, home.dayOrder)));
  const shown = [home.lead, ...home.collections.flatMap((c) => c.recipes)].flatMap((r) => (r ? [r.recipe.id] : []));
  // Dishes this person could eat, so that the pictures never promise something they can't have.
  const fits = [...new Map([...(home.lead ? [home.lead] : []), ...home.collections.flatMap((c) => c.recipes)].map((r) => [r.recipe.id, r.recipe])).values()], pictures = [...fits.filter((r) => r.dishType === "main"), ...fits.filter((r) => r.dishType !== "main")].map(pictureOf);
  const saved = d.person.activity.saved.flatMap((id) => { const r = x.catalogue.recipes.find((y) => y.id === id); return r && assess(r, d.person.safety, x.catalogue.ingredients).status !== "blocked" ? [r] : []; }).slice(0, 6);
  const meal = mealForHour(x.clock.hour) as keyof typeof GREETING;
  return (
    <>
      <TabTop title={<><span className="inline-block">{GREETING[meal]},</span> {account.firstName}</>} />
      <Start fan={pictures.slice(0, 3)} explore={pictures.slice(3, 5)} today={x.clock.day} />
      {x.catalogue.recipes.some((r) => r.status === "draft") && <p className="mt-3 text-small text-muted">{isOnline() ? "Only admins see recipes marked Draft. They" : "Test copy. Recipes marked Draft"} haven’t been cooked or checked yet.</p>}
      <StartAhead items={aheadCards(m)} />
      <UseSoon m={m} short />
      {home.lead && <Section title={`Today’s idea for ${meal}`}><RecipeCard card={rankedCard(home.lead, m)} look="lead" /></Section>}
      {saved.length > 0 && <Section title="Recently saved" action={<Link href="/cookbook" className={textLink}>Cookbook</Link>}><CardStrip cards={saved.map((r) => card(r, m))} /></Section>}
      {home.suggestReviewingPreferences && (
        <div className="mt-6"><Notice>{x.catalogue.recipes.length === 0 ? <p>No recipes have been published yet. Please come back soon.</p> : <><p>Only a few recipes fit your profile right now. Changing optional preferences, such as equipment or hidden cuisines, may show more.</p><Link href="/profile" className={textLink}>Review your preferences</Link></>}</Notice></div>
      )}
      {home.collections.map((c) => (
        <Section key={c.id} title={c.title} action={c.id === "kitchen" && <Link href="/kitchen/matches" className={textLink}>See all</Link>}>
          {c.id === "all" ? <CardList cards={c.recipes.map((r) => rankedCard(r, m))} /> : <CardStrip cards={c.recipes.map((r) => rankedCard(r, m))} />}
        </Section>
      ))}
      {x.catalogue.recipes.length > 0 && !home.lead && !home.collections.length && <Empty title="No recipes to suggest yet" action={<ButtonLink href="/discover">Go to Discover</ButtonLink>}>None of our recipes fit your profile and equipment at the moment.</Empty>}
      <Seen kind="shown" recipes={shown} />
    </>
  );
}
