import type { Metadata } from "next";
import Link from "next/link";
import { addDays, weekStart } from "@/domain/dates";
import { planWeek, repeatWeek, WEEKS_EITHER_SIDE } from "@/domain/plan";
import { me } from "@/server/app";
import { artOf, dayName, dayNumber, dayText, pictureOf, shortDay, weekText } from "@/server/views";
import { TabTop } from "@/ui/navigation";
import { ButtonLink, WeekNav } from "@/ui/parts";
import { WeekPlan, type Day } from "@/ui/screens/plan";

export const metadata: Metadata = { title: "Weekly plan" };
/** P1 */
export default async function Plan({ searchParams }: PageProps<"/plan">) {
  const { x, d } = await me(), asked = (await searchParams)["week"], today = x.clock.day, now = weekStart(today);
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
    meals: y.meals.map((m) => ({ meal: m.meal, label: m.meal[0]!.toUpperCase() + m.meal.slice(1), full: m.full, dishes: m.dishes.map((z) => { const r = recipes.get(z.recipeId); return { ...z, name: r?.name ?? "Recipe no longer available", picture: r ? pictureOf(r) : { photo: null, art: artOf(z.recipeId) } }; }) })),
  }));
  return (
    <>
      <TabTop title="Weekly plan" />
      <WeekNav title={weekText(start)} {...(w.hasPrevious ? { previous: `/plan?week=${addDays(start, -7)}` } : {})} {...(w.hasNext ? { next: `/plan?week=${addDays(start, 7)}` } : {})}>
        {start === now ? "This week" : start === addDays(now, 7) ? "Next week" : start < now ? "Past week. You can still mark dishes as cooked." : <Link href="/plan" className="underline underline-offset-4">Back to this week</Link>}
      </WeekNav>
      {w.editable && <ButtonLink href={`/plan/shopping${start === now ? "" : `?week=${start}`}`} look="second" wide icon="list" className="my-3">Shopping list</ButtonLink>}
      <WeekPlan key={start} days={days} editable={w.editable} repeat={repeat} />
    </>
  );
}
