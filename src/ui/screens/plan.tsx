"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { cookPlannedAction, movePlannedAction, planDishAction, removePlannedAction, repeatWeekAction, replacePlannedAction, servePlannedAction, undoRemovePlannedAction, undoRepeatAction } from "@/actions/food";
import type { Card } from "@/server/views";
import { useMessages, useRun } from "@/ui/messages";
import { isRestoring, useAppInfo } from "@/ui/navigation";
import { Button, cx, FieldError, Tag } from "@/ui/parts";
import { PlanForm, RecipeCard } from "@/ui/recipes";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { Servings } from "@/ui/stepper";
import { Icon } from "@/ui/icons";

export interface Dish { id: string; recipeId: string; name: string; servings: number; cooked: boolean; unavailable: boolean; date: string; meal: string }
export interface Day { date: string; name: string; short: string; number: string; label: string; isToday: boolean; meals: { meal: string; label: string; full: boolean; dishes: Dish[] }[] }

/** P3 */
function Options({ dish, editable, move, setMove }: { dish: Dish; editable: boolean; move: boolean; setMove: () => void }) {
  const close = useCloseSheet(), { run, say } = useMessages(), info = useAppInfo();
  const [n, setN] = useState(dish.servings), [error, setError] = useState(""), [go, busy] = useRun();
  if (move) {
    return <PlanForm start={dish} button="Move" onSubmit={async (date, meal) => {
      const r = await run(() => movePlannedAction(dish.id, date, meal), { quiet: true });
      if (!r.ok) return r.message;
      close(() => say(`Moved to ${meal}, ${info.days.find((d) => d.date === date)?.label ?? date}`));
      return undefined;
    }} />;
  }
  const change = editable && !dish.unavailable;
  return (
    <div className="space-y-2">
      {dish.unavailable && <p>This recipe no longer fits your profile. Its ingredients aren’t in your shopping list.</p>}
      {change && <div className="space-y-2 pb-3"><Servings value={n} onChange={setN} /><FieldError>{error}</FieldError>
        {n !== dish.servings && <Button wide busy={busy} onClick={async () => { const r = await go(() => servePlannedAction(dish.id, n), { quiet: true }); if (r.ok) close(); else setError(r.message); }}>Save servings</Button>}</div>}
      <ButtonLinkIn href={`/recipe/${dish.recipeId}`}>{dish.unavailable ? "See why" : "Open recipe"}</ButtonLinkIn>
      {!dish.unavailable && <Button look="second" wide onClick={() => close(() => void run(() => cookPlannedAction(dish.id, !dish.cooked), { done: dish.cooked ? "Marked as not cooked" : `${dish.name} marked as cooked`, undo: () => cookPlannedAction(dish.id, dish.cooked) }))}>{dish.cooked ? "Mark as not cooked" : "Mark as cooked"}</Button>}
      {editable && <>
        <ButtonLinkIn href={`/plan/choose?replace=${dish.id}`}>Replace</ButtonLinkIn>
        {!dish.unavailable && <Button look="second" wide onClick={setMove}>Move to…</Button>}
        <Button look="danger" wide onClick={() => close(() => void run(() => removePlannedAction(dish.id), { done: `${dish.name} removed`, undo: (was) => undoRemovePlannedAction(was) }))}>Remove</Button></>}
    </div>
  );
}
function ButtonLinkIn({ href, children }: { href: string; children: string }) {
  const close = useCloseSheet(), router = useRouter();
  return <Button look="second" wide role="link" onClick={() => close(() => router.push(href))}>{children}</Button>;
}

const dishes = (n: number) => `${n} dish${n === 1 ? "" : "es"}`;
/** PLN-10 */
function Repeat({ week, count }: { week: string; count: number }) {
  const [go, busy] = useRun();
  return <Button look="second" wide icon="again" busy={busy} className="mb-3" onClick={() => void go(() => repeatWeekAction(week), {
    done: (r) => `${dishes(r.added.length)} added${r.leftOut ? `. ${dishes(r.leftOut)} left out, because ${r.leftOut === 1 ? "it doesn’t" : "they don’t"} fit your profile` : ""}`, undo: (r) => undoRepeatAction(r.added),
  })}>Repeat last week ({dishes(count)})</Button>;
}

/** P1 */
export function WeekPlan({ days, editable, repeat = 0 }: { days: Day[]; editable: boolean; repeat?: number }) {
  const [open, setOpen] = useState<{ id: string; move: boolean } | null>(null);
  const dish = open && days.flatMap((d) => d.meals.flatMap((m) => m.dishes)).find((d) => d.id === open.id);
  const start = days[0]!.date;
  useEffect(() => {
    // Opens on today (PLN-01), unless coming back to where the person was.
    if (isRestoring() || window.location.hash) return;
    document.querySelector("[data-today]")?.scrollIntoView({ block: "start" });
  }, [start]);
  return (
    <>
      {repeat > 0 && <Repeat week={start} count={repeat} />}
      <nav aria-label="Days" className="sticky top-0 z-5 -mx-4 flex border-b border-line bg-surface px-1">{days.map((d) => <a key={d.date} href={`#day-${d.date}`} aria-current={d.isToday ? "date" : undefined} className={cx("flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center text-small", d.isToday && "font-semibold underline underline-offset-4")}><span className="text-day">{d.short}</span>{" "}<span className="text-date">{d.number}</span></a>)}</nav>
      {days.map((d) => (
        <section key={d.date} id={`day-${d.date}`} aria-label={d.label} data-today={d.isToday || undefined} className="pt-6">
          <h2 className="text-title font-semibold">{d.isToday ? `Today, ${d.label}` : d.label}</h2>
          {d.meals.map((m) => (
            <div key={m.meal} className="mt-3 rounded-card border border-line p-3">
              <div className="flex flex-wrap items-center justify-between"><h3 className="font-semibold">{m.label}</h3>
                {editable && !m.full && <Link href={`/plan/choose?date=${d.date}&meal=${m.meal}`} aria-label={`Add to ${m.label.toLowerCase()}, ${d.label}`} className="inline-flex min-h-11 items-center gap-1 px-2 font-semibold"><Icon name="plus" className="size-5" />Add</Link>}
                {editable && m.full && <span className="text-small text-muted">Full (4 dishes)</span>}</div>
              {m.dishes.length > 0 ? <ul>{m.dishes.map((x) => (
                <li key={x.id}><button type="button" aria-haspopup="dialog" className="flex min-h-12 w-full items-center gap-2 border-t border-line py-2 text-left" onClick={() => setOpen({ id: x.id, move: false })}>
                  <span className={cx("min-w-0 flex-1", x.unavailable && "text-muted line-through")}>{x.name}</span>
                  {x.unavailable ? <Tag>Unavailable</Tag> : x.cooked ? <Tag>Cooked</Tag> : <span className="text-small text-muted">Serves {x.servings}</span>}<Icon name="more" className="size-5" /></button></li>))}</ul>
                : !editable && <p className="text-muted">Nothing planned</p>}
            </div>))}
        </section>))}
      <Sheet open={Boolean(dish)} onClose={() => setOpen(null)} title={dish ? (open.move ? `Move ${dish.name}` : dish.name) : ""}>{dish && <Options dish={dish} editable={editable} move={open.move} setMove={() => setOpen({ ...open, move: true })} />}</Sheet>
    </>
  );
}

/** P2 rows */
export function Choose({ cards, date, meal, replace }: { cards: (Card & { unavailable?: boolean })[]; date: string; meal: string; replace?: string }) {
  const router = useRouter(), { servings } = useAppInfo(), [go, busy] = useRun();
  const pick = async (c: Card) => {
    const r = await go<unknown>(() => (replace ? replacePlannedAction(replace, c.id) : planDishAction(date, meal, c.id, servings)), { done: replace ? `Replaced with ${c.name}` : `${c.name} added to ${meal}` });
    if (r.ok) router.push(`/plan?week=${date}#day-${date}`);
  };
  return <><h2 className="sr-only">Recipes to choose from</h2><ul className="mt-4 space-y-3">{cards.map((c) => <li key={c.id}><RecipeCard card={c}>{c.unavailable ? <p className="text-small">Doesn’t fit your profile any more.</p> : <Button wide busy={busy} aria-label={`${replace ? "Use this instead" : `Add to ${meal}`}: ${c.name}`} onClick={() => void pick(c)}>{replace ? "Use this instead" : `Add to ${meal}`}</Button>}</RecipeCard></li>)}</ul></>;
}
