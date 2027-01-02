import type { Metadata } from "next";
import Link from "next/link";
import { addDays, weekStart } from "@/domain/dates";
import { planWeek, repeatWeek, WEEKS_EITHER_SIDE } from "@/domain/plan";
import { NOW_MEALS } from "@/domain/now";
import { minutesUntil } from "@/domain/week";
import { me } from "@/server/app";
import { artOf, dayName, dayNumber, dayText, goesWith, pictureOf, shortDay, weekText } from "@/server/views";
import { TabTop } from "@/ui/navigation";
import { ButtonLink, WeekNav } from "@/ui/parts";
import { WeekPlan, type Day } from "@/ui/screens/plan";

export const metadata: Metadata = { title: "Weekly plan" };
/** P1 */
export default async function Plan({ searchParams }: PageProps<"/plan">) {
  const who = await me(), { x, d } = who, asked = (await searchParams)["week"], today = x.clock.day, now = weekStart(today);
  let start = now;
  try { if (typeof asked === "string") start = weekStart(asked); } catch { /* not a date: show this week */ }
  if (start < addDays(now, -7 * WEEKS_EITHER_SIDE) || start > addDays(now, 7 * WEEKS_EITHER_SIDE)) start = now;
  const w = planWeek(d.plan, start, d.person.tastes.extraMeals, { today, safety: d.person.safety, catalogue: x.catalogue });
  // Offered only while the week is empty, so it never gets in the way.
  const empty = w.days.every((y) => y.meals.every((m) => !m.dishes.length));
  const repeat = w.editable && empty ? repeatWeek(d.plan, start, () => "new", { today, safety: d.person.safety, catalogue: x.catalogue }).added.length : 0;
  const recipes = new Map(x.catalogue.recipes.map((r) => [r.id, r]));
  const days: Day[] = w.days.map((y) => ({
    date: y.date, name: dayName(y.date), short: shortDay(y.date), number: dayNumber(y.date), label: dayText(y.date), isToday: y.isToday,
    meals: y.meals.map((m) => ({ meal: m.meal, label: m.meal[0]!.toUpperCase() + m.meal.slice(1), full: m.full, dishes: m.dishes.map((z) => { const r = recipes.get(z.recipeId); const meal = NOW_MEALS.find((v) => v === m.meal), there = new Set(m.dishes.map((y2) => y2.recipeId));
      return { id: z.id, recipeId: z.recipeId, servings: z.servings, cooked: z.cooked, unavailable: z.unavailable, date: z.date, meal: z.meal, flexible: z.flexible ?? false, canSwap: w.editable && Boolean(meal) && minutesUntil(y.date, meal!, x.clock) > 0,
        goesWith: r && !m.full && !z.unavailable ? goesWith(r, who).filter((o) => !there.has(o.id)).map((o) => ({ id: o.id, name: o.name })) : [], name: r?.name ?? "Recipe no longer available", picture: r ? pictureOf(r) : { photo: null, art: artOf(z.recipeId) } }; }) })),
  }));
  return (
    <>
      <TabTop title="Weekly plan" />
      <WeekNav title={weekText(start)} {...(w.hasPrevious ? { previous: `/plan?week=${addDays(start, -7)}` } : {})} {...(w.hasNext ? { next: `/plan?week=${addDays(start, 7)}` } : {})}>
        {start === now ? "This week" : start === addDays(now, 7) ? "Next week" : start < now ? "Past week. You can still mark dishes as cooked." : <Link href="/plan" className="underline underline-offset-4">Back to this week</Link>}
      </WeekNav>
      {w.editable && <div className="my-3 flex flex-wrap gap-2"><ButtonLink href={`/plan/week?week=${start}`} icon="plan" look={days.some((y) => y.meals.some((v) => v.dishes.some((z) => z.flexible && z.canSwap && !z.cooked))) ? "second" : "main"} className="flex-1">Plan my week</ButtonLink><ButtonLink href={`/plan/shopping${start === now ? "" : `?week=${start}`}`} look="second" icon="list" className="flex-1">Shopping list</ButtonLink></div>}
      <WeekPlan key={start} days={days} editable={w.editable} repeat={repeat} />
    </>
  );
}
