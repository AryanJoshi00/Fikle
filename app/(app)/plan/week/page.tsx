import type { Metadata } from "next";
import { addDays, weekDays, weekStart } from "@/domain/dates";
import { NOW_MEALS } from "@/domain/now";
import { WEEKS_EITHER_SIDE } from "@/domain/plan";
import { minutesUntil } from "@/domain/week";
import { me } from "@/server/app";
import { dayName, dayText, weekText } from "@/server/views";
import { Top } from "@/ui/navigation";
import { WeekForm } from "@/ui/screens/week";

export const metadata: Metadata = { title: "Plan my week" };
/** P7 (PLN-13) */
export default async function PlanMyWeek({ searchParams }: PageProps<"/plan/week">) {
  const { x, d } = await me(), asked = (await searchParams)["week"], now = weekStart(x.clock.day);
  const open = (week: string) => weekDays(week).filter((y) => y >= x.clock.day && NOW_MEALS.some((v) => minutesUntil(y, v, x.clock) > 0));
  let want: string | undefined;
  try { if (typeof asked === "string") { const w = weekStart(asked); if (w >= now && w <= addDays(now, 7 * WEEKS_EITHER_SIDE) && open(w).length) want = w; } } catch { /* not a date */ }
  const weeks = [...new Set([now, addDays(now, 7), ...(want ? [want] : [])])].filter((w) => open(w).length).sort();
  return (
    <>
      <Top title="Plan my week" back="/plan" />
      {/* Near the end of a week, the next one is the useful one. */}
      <WeekForm servings={d.person.tastes.servings} start={want ?? weeks.find((w) => open(w).length > 2) ?? weeks[0]!}
        weeks={weeks.map((w) => ({ start: w, label: w === now ? "This week" : w === addDays(now, 7) ? "Next week" : weekText(w), days: open(w).map((y) => ({ date: y, name: y === x.clock.day ? "Today" : dayName(y), label: dayText(y) })) }))} />
    </>
  );
}
