import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { buildHome, mealForHour } from "@/domain/home";
import { isOnline, me } from "@/server/app";
import { asAccount } from "@/server/db";
import { saveHomeOrder } from "@/server/store";
import { rankedCard } from "@/server/views";
import { Icon } from "@/ui/icons";
import { Seen } from "@/ui/navigation";
import { ButtonLink, Empty, input, Notice, Section } from "@/ui/parts";
import { CardList, CardStrip, RecipeCard } from "@/ui/recipes";

export const metadata: Metadata = { title: { absolute: "Home | Fickle" } };
const GREETING = { breakfast: "Good morning", lunch: "Good afternoon", dinner: "Good evening" };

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
      <header className="flex items-center gap-3 pt-4">
        <h1 className="min-w-0 flex-1 text-heading font-semibold">{GREETING[meal]}, {account.firstName}</h1>
        <Link href="/profile" aria-label="Your profile" className="flex size-11 shrink-0 items-center justify-center rounded-round border border-edge font-semibold">{[...account.firstName][0]?.toUpperCase()}</Link>
      </header>
      <Link href="/discover/search" className={`${input} mt-4 flex items-center gap-2 text-muted`}><Icon name="search" className="size-5" />Search recipes, ingredients or cuisines</Link>
      {!isOnline() && <p className="mt-3 text-small text-muted">Test copy. Recipes marked Draft haven’t been cooked or checked yet.</p>}
      {home.lead && <Section title={`Today’s idea for ${meal}`}><RecipeCard card={rankedCard(home.lead, m)} look="lead" /></Section>}
      <div className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3">
        <ButtonLink look="second" href="/kitchen" icon="kitchen" className="min-h-16">What’s in your kitchen?</ButtonLink>
        <ButtonLink look="second" href="/plan" icon="plan" className="min-h-16">Plan this week</ButtonLink>
      </div>
      {home.suggestReviewingPreferences && (
        <div className="mt-6"><Notice>{x.catalogue.recipes.length === 0 ? <p>No recipes have been published yet. Please come back soon.</p> : <><p>Only a few recipes fit your profile right now. Changing optional preferences, such as equipment or hidden cuisines, may show more.</p><Link href="/profile" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Review your preferences</Link></>}</Notice></div>
      )}
      {home.collections.map((c) => (
        <Section key={c.id} title={c.title} action={c.id === "kitchen" && <Link href="/kitchen/matches" className="py-2 underline underline-offset-4">See all</Link>}>
          {c.id === "all" ? <CardList cards={c.recipes.map((r) => rankedCard(r, m))} /> : <CardStrip cards={c.recipes.map((r) => rankedCard(r, m))} />}
        </Section>
      ))}
      {x.catalogue.recipes.length > 0 && !home.lead && !home.collections.length && <Empty title="No recipes to suggest yet" action={<ButtonLink href="/discover">Go to Discover</ButtonLink>}>None of our recipes fit your profile and equipment at the moment.</Empty>}
      <Seen kind="shown" recipes={shown} />
    </>
  );
}
