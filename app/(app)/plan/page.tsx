import type { Metadata } from "next";
import Link from "next/link";
import { addDays, weekStart } from "@/domain/dates";
import { planWeek, repeatWeek, WEEKS_EITHER_SIDE } from "@/domain/plan";
import { me } from "@/server/app";
import { dayName, dayNumber, dayText, shortDay, weekText } from "@/server/views";
import { Icon } from "@/ui/icons";
import { ButtonLink } from "@/ui/parts";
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
  const nameOf = new Map(x.catalogue.recipes.map((r) => [r.id, r.name]));
  const days: Day[] = w.days.map((y) => ({
    date: y.date, name: dayName(y.date), short: shortDay(y.date), number: dayNumber(y.date), label: dayText(y.date), isToday: y.isToday,
    meals: y.meals.map((m) => ({ meal: m.meal, label: m.meal[0]!.toUpperCase() + m.meal.slice(1), full: m.full, dishes: m.dishes.map((z) => ({ ...z, name: nameOf.get(z.recipeId) ?? "Recipe no longer available" })) })),
  }));
  const arrow = "flex size-11 items-center justify-center";
  return (
    <>
      <header className="pt-4"><h1 className="text-heading font-semibold">Weekly plan</h1>
        <div className="mt-2 flex items-center">
          {w.hasPrevious ? <Link className={arrow} aria-label="Previous week" href={`/plan?week=${addDays(start, -7)}`}><Icon name="back" /></Link> : <span className={arrow} />}
          <p className="flex-1 text-center"><span className="block font-semibold">{weekText(start)}</span><span className="text-small text-muted">{start === now ? "This week" : start === addDays(now, 7) ? "Next week" : start < now ? "Past week. You can still mark dishes as cooked." : <Link href="/plan" className="underline underline-offset-4">Back to this week</Link>}</span></p>
          {w.hasNext ? <Link className={arrow} aria-label="Next week" href={`/plan?week=${addDays(start, 7)}`}><Icon name="next" /></Link> : <span className={arrow} />}
        </div>
      </header>
      {w.editable && <ButtonLink href={`/plan/shopping${start === now ? "" : `?week=${start}`}`} look="second" wide icon="list" className="my-3">Shopping list</ButtonLink>}
      <WeekPlan key={start} days={days} editable={w.editable} repeat={repeat} />
    </>
  );
}
