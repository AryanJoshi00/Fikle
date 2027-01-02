"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { planWeekAction, undoPlannedAction } from "@/actions/food";
import { useRun } from "@/ui/messages";
import { Button, Choice, Choices, FieldError } from "@/ui/parts";
import { Servings } from "@/ui/stepper";

const MEALS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["dinner", "Dinner"], ["snack", "Snacks"]] as const;
interface Week { start: string; label: string; days: { date: string; name: string; label: string }[] }
const flip = (xs: string[], v: string) => (xs.includes(v) ? xs.filter((x) => x !== v) : [...xs, v]);
/** P7: three questions. Diet, dislikes and what's at home are already known. */
export function WeekForm({ weeks, start, servings }: { weeks: Week[]; start: string; servings: number }) {
  const router = useRouter(), [go, busy] = useRun(), all = (w: string) => weeks.find((x) => x.start === w)!.days.map((d) => d.date);
  const [n, setN] = useState(servings), [meals, setMeals] = useState<string[]>(["lunch", "dinner"]), [week, setWeek] = useState(start), [days, setDays] = useState(() => all(start)), [error, setError] = useState("");
  const here = weeks.find((w) => w.start === week)!, every = days.length === here.days.length;
  const submit = async () => {
    if (!meals.length || !days.length) { setError(meals.length ? "Choose at least one day." : "Choose at least one meal."); return; }
    const r = await go(() => planWeekAction({ days, meals, servings: n }), { quiet: true, done: (v) => `${v.added.length} dish${v.added.length === 1 ? "" : "es"} planned${v.empty ? `. Nothing fitted ${v.empty} other meal${v.empty === 1 ? "" : "s"}` : ""}`, undo: (v) => undoPlannedAction(v.added) });
    if (r.ok) router.replace(`/plan?week=${week}`); else setError(r.message);
  };
  return (
    <div className="mt-3 space-y-8">
      <section aria-label="How many people are we cooking for?"><h2 className="text-title font-semibold">How many people are we cooking for?</h2><div className="mt-3 rounded-card bg-soft py-2 pr-2 pl-4"><Servings value={n} onChange={setN} label="People" many="people" /></div></section>
      <Choices legend="Which meals would you like to plan?">{MEALS.map(([v, l]) => <Choice key={v} type="checkbox" checked={meals.includes(v)} onChange={() => { setError(""); setMeals(flip(meals, v)); }}>{l}</Choice>)}</Choices>
      <div>
        <Choices legend="Which days should we plan for?" hint="Untick any day you don’t need.">{weeks.length > 1 && weeks.map((w) => <Choice key={w.start} type="radio" name="week" checked={week === w.start} onChange={() => { setError(""); setWeek(w.start); setDays(all(w.start)); }}>{w.label}</Choice>)}</Choices>
        <div className="mt-4"><Choices legend="Days" hideLegend>
          {here.days.length > 1 && <Choice type="checkbox" checked={every} onChange={() => { setError(""); setDays(every ? [] : all(week)); }}>{here.days.length === 7 ? "Entire week" : "Every day left"}</Choice>}
          {here.days.map((d) => <Choice key={d.date} type="checkbox" checked={days.includes(d.date)} onChange={() => { setError(""); setDays(flip(days, d.date)); }}>{d.name}<span className="sr-only">, {d.label}</span></Choice>)}</Choices></div>
      </div>
      <div><p className="mb-3 text-small text-muted">We’ll use your food profile, your kitchen and what you’ve liked. Meals that already have a dish stay as they are, and you can change anything afterwards.</p>
        <FieldError>{error}</FieldError><Button wide className="mt-2" icon="plan" busy={busy} onClick={() => void submit()}>{busy ? "Planning your meals" : "Suggest my meals"}</Button></div>
    </div>
  );
}
