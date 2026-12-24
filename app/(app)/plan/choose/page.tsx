import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { planSuggestions } from "@/domain/plan";
import { assess } from "@/domain/safety";
import { search } from "@/domain/search";
import { MEALS, type Meal } from "@/domain/vocabulary";
import { me } from "@/server/app";
import { card, dayText, planDays, rankedCard } from "@/server/views";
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
  const okDate = dish || planDays(x.clock.day).some((y) => y.date === date) || /^\d{4}-\d\d-\d\d$/.test(date);
  if ((p["replace"] && !dish) || !okDate || !MEALS.includes(meal)) redirect("/plan");
  const tab = TABS.find(([t]) => t === p["tab"])?.[0] ?? "suggested", q = String(p["q"] ?? "").slice(0, 100).trim();
  const here = (more: Record<string, string>) => `/plan/choose?${new URLSearchParams({ ...(dish ? { replace: dish.id } : { date, meal }), ...more })}`;
  const fits = (id: string) => { const r = x.catalogue.recipes.find((y) => y.id === id); return r && assess(r, d.person.safety, x.catalogue.ingredients).status !== "blocked"; };
  const cards = tab === "suggested" ? planSuggestions(d.plan, date, meal, d.person, x.catalogue).map((r) => rankedCard(r, m))
    : tab === "saved" ? d.person.activity.saved.flatMap((id) => { const r = x.catalogue.recipes.find((y) => y.id === id); return r ? [{ ...card(r, m), unavailable: !fits(id) }] : []; })
      : search(d.person, x.catalogue, q).results.map((r) => rankedCard(r, m));
  return (
    <>
      <Top title={dish ? "Choose a replacement" : `Add to ${meal}`} back="/plan" />
      <p className="pl-12 text-muted">{dayText(date)}</p>
      <nav aria-label="Where to look" className="mt-4 flex flex-wrap gap-1 rounded-control bg-soft p-1">{TABS.map(([t, l]) => <Link key={t} replace href={here({ tab: t })} aria-current={tab === t ? "page" : undefined} className={cx("flex min-h-11 flex-1 items-center justify-center rounded-control px-2", tab === t ? "bg-accent font-semibold text-on-accent" : "text-muted")}>{l}</Link>)}</nav>
      {tab === "search" && (
        <form role="search" action="/plan/choose" className="mt-4 flex gap-2">{Object.entries({ ...(dish ? { replace: dish.id } : { date, meal }), tab: "search" }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <input type="search" name="q" defaultValue={q} aria-label="Search recipes" placeholder="Recipe, ingredient or cuisine" className={input} /><Button type="submit">Search</Button></form>
      )}
      {cards.length ? <Choose cards={cards} date={date} meal={meal} {...(dish ? { replace: dish.id } : {})} />
        : <Empty title={tab === "saved" ? "No saved recipes yet" : tab === "search" ? "No recipes match" : "No suggestions left for this meal"}>{tab === "suggested" ? "Try Search to see everything that fits your profile." : tab === "search" ? "Try another word." : "Save a recipe and it will appear here."}</Empty>}
    </>
  );
}
