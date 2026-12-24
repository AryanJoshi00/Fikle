import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { addDays, weekStart } from "@/domain/dates";
import { planSuggestions, WEEKS_EITHER_SIDE } from "@/domain/plan";
import { assess } from "@/domain/safety";
import { search } from "@/domain/search";
import { MEALS, type Meal } from "@/domain/vocabulary";
import { me } from "@/server/app";
import { card, dayText, rankedCard } from "@/server/views";
import { Top } from "@/ui/navigation";
import { Button, cx, Empty, input } from "@/ui/parts";
import { Choose } from "@/ui/screens/plan";

export const metadata: Metadata = { title: "Choose a recipe" };
const TABS = [["suggested", "Suggested"], ["saved", "Saved"], ["search", "Search"]] as const;
/** P2. Every list obeys the profile (PLN-07). */
export default async function ChoosePage({ searchParams }: PageProps<"/plan/choose">) {
  const m = await me(), { x, d } = m, p = await searchParams;
  const dish = typeof p["replace"] === "string" ? d.plan.find((y) => y.id === p["replace"]) : undefined;
  const date = dish?.date ?? String(p["date"] ?? ""), meal = (dish?.meal ?? p["meal"]) as Meal;
  // Any day of a week that can still be changed, including days of this week that have passed.
  let open = false;
  try { const week = weekStart(date), now = weekStart(x.clock.day); open = week >= now && week <= addDays(now, 7 * WEEKS_EITHER_SIDE); } catch { /* not a date */ }
  if ((p["replace"] && !dish) || !open || !MEALS.includes(meal)) redirect("/plan");
  const tab = TABS.find(([t]) => t === p["tab"])?.[0] ?? "suggested", q = String(p["q"] ?? "").slice(0, 100).trim();
  const here = (more: Record<string, string>) => `/plan/choose?${new URLSearchParams({ ...(dish ? { replace: dish.id } : { date, meal }), ...more })}`;
  const fits = (id: string) => { const r = x.catalogue.recipes.find((y) => y.id === id); return r && assess(r, d.person.safety, x.catalogue.ingredients).status !== "blocked"; };
  const found = tab === "search" ? search(d.person, x.catalogue, q) : undefined;
  const cards = tab === "suggested" ? planSuggestions(d.plan, date, meal, d.person, x.catalogue).map((r) => rankedCard(r, m))
    : tab === "saved" ? d.person.activity.saved.flatMap((id) => { const r = x.catalogue.recipes.find((y) => y.id === id); return r ? [{ ...card(r, m), unavailable: !fits(id) }] : []; })
      : found!.results.map((r) => rankedCard(r, m));
  return (
    <>
      <Top title={dish ? "Choose a replacement" : `Add to ${meal}`} back={`/plan?week=${date}`} />
      <p className="pl-12 text-muted">{dayText(date)}</p>
      <nav aria-label="Where to look" className="mt-4 flex flex-wrap gap-1 rounded-control bg-soft p-1">{TABS.map(([t, l]) => <Link key={t} replace href={here({ tab: t })} aria-current={tab === t ? "page" : undefined} className={cx("flex min-h-11 flex-1 items-center justify-center rounded-control px-2", tab === t ? "bg-accent font-semibold text-on-accent" : "text-muted")}>{l}</Link>)}</nav>
      {tab === "search" && (
        <Form role="search" action="/plan/choose" replace scroll={false} className="mt-4 flex gap-2">{Object.entries({ ...(dish ? { replace: dish.id } : { date, meal }), tab: "search" }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <input type="search" name="q" defaultValue={q} aria-label="Search recipes" placeholder="Recipe, ingredient or cuisine" className={input} /><Button type="submit">Search</Button></Form>
      )}
      {found && <p role="status" className="mt-4 text-muted">{cards.length} recipe{cards.length === 1 ? "" : "s"}{found.hiddenMessage && `. ${found.hiddenMessage}.`}</p>}
      {cards.length ? <Choose cards={cards} date={date} meal={meal} {...(dish ? { replace: dish.id } : {})} />
        : <Empty title={tab === "saved" ? "No saved recipes yet" : tab === "search" ? found?.nothingFound?.message ?? "No recipes match" : "No suggestions left for this meal"}>{tab === "suggested" ? "Try Search to see everything that fits your profile." : tab === "search" ? "Try another word." : "Save a recipe and it will appear here."}</Empty>}
    </>
  );
}
