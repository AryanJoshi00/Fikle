import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { buildHome, mealForHour } from "@/domain/home";
import { isOnline, me } from "@/server/app";
import { asAccount } from "@/server/db";
import { saveHomeOrder } from "@/server/store";
import { aheadCards, rankedCard, shortDay } from "@/server/views";
import type { ReactNode } from "react";
import { Seen, TabTop } from "@/ui/navigation";
import { ButtonLink, cx, Dabba, Empty, Notice, SearchLink, Section, textLink } from "@/ui/parts";
import { CardList, CardStrip, RecipeCard } from "@/ui/recipes";
import { StartAhead } from "@/ui/start-ahead";

export const metadata: Metadata = { title: { absolute: "Home | Fickle" } };
const GREETING = { breakfast: "Good morning", lunch: "Good afternoon", dinner: "Good evening" };

const Shortcut = ({ href, className, picture, children }: { href: string; className: string; picture: ReactNode; children: string }) => (
  <Link href={href} className={cx("relative flex min-h-36 overflow-hidden rounded-card p-4 transition-transform duration-100 active:scale-[0.98]", className)}>{picture}<span className="relative text-title font-semibold">{children}</span></Link>
);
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
  const meal = mealForHour(x.clock.hour) as keyof typeof GREETING;
  return (
    <>
      <TabTop title={<><span className="inline-block">{GREETING[meal]},</span> {account.firstName}</>}><div className="mt-5"><SearchLink href="/discover/search">Search recipes, ingredients or cuisines</SearchLink></div></TabTop>
      {x.catalogue.recipes.some((r) => r.status === "draft") && <p className="mt-3 text-small text-muted">{isOnline() ? "Only admins see recipes marked Draft. They" : "Test copy. Recipes marked Draft"} haven’t been cooked or checked yet.</p>}
      <StartAhead items={aheadCards(m)} />
      {home.lead && <Section title={`Today’s idea for ${meal}`}><RecipeCard card={rankedCard(home.lead, m)} look="lead" /></Section>}
      <div className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3">
        <Shortcut href="/kitchen" className="bg-haldi" picture={<Dabba className="absolute -right-8 -bottom-12 w-32" />}>What’s in your kitchen?</Shortcut>
        <Shortcut href="/plan" className="bg-tint" picture={<Leaf date={x.clock.day} />}>Plan this week</Shortcut>
      </div>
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
