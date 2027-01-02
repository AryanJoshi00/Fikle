"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { cookPlannedAction, keepPlannedAction, keepWeekAction, movePlannedAction, planDishAction, removePlannedAction, repeatWeekAction, replacePlannedAction, servePlannedAction, tryAnotherAction, tryOthersAction, undoChangedAction, undoPlannedAction, undoRemovePlannedAction } from "@/actions/food";
import type { UsedView } from "@/domain/using";
import type { Card } from "@/server/views";
import { useMessages, useRun } from "@/ui/messages";
import { isRestoring, JumpLink, useAppInfo, useReturnTo } from "@/ui/navigation";
import { Button, Choice, Choices, cx, FieldError, IconButton, MenuRow, Photo, Tag, textLink, type Picture } from "@/ui/parts";
import { cardGrid, cardRow, PlanForm, RecipeCard } from "@/ui/recipes";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { hasUses, Used } from "./recipe";
import { Servings } from "@/ui/stepper";
import { Icon, type IconName } from "@/ui/icons";

export interface Dish { id: string; recipeId: string; name: string; servings: number; cooked: boolean; unavailable: boolean; date: string; meal: string; picture: Picture; /** Suggested by "Plan my week" and not kept yet (PLN-14). */ flexible: boolean; /** Its meal hasn't passed, so another dish can be suggested. */ canSwap: boolean; /** What would complete the meal (RCP-13). */ goesWith: { id: string; name: string }[] }
export interface Day { date: string; name: string; short: string; number: string; label: string; isToday: boolean; meals: { meal: string; label: string; full: boolean; dishes: Dish[] }[] }

type Step = "menu" | "move" | "with";
/** RCP-13, from the plan: what would make this a whole meal. */
function Complete({ dish }: { dish: Dish }) {
  const close = useCloseSheet(), { run, say } = useMessages(), [go, busy] = useRun(), [also, setAlso] = useState<string[]>([]), [error, setError] = useState("");
  return (
    <div className="space-y-5">
      <Choices legend={`What goes with ${dish.name}?`} hint={`For the same ${dish.meal} and servings.`} stacked>{dish.goesWith.map((o) => <Choice key={o.id} type="checkbox" card checked={also.includes(o.id)} onChange={() => { setError(""); setAlso(also.includes(o.id) ? also.filter((x) => x !== o.id) : [...also, o.id]); }}>{o.name}</Choice>)}</Choices>
      <FieldError>{error}</FieldError>
      <Button wide busy={busy} onClick={async () => {
        const [first, ...rest] = also; if (!first) { setError("Choose at least one dish."); return; }
        const r = await go(() => planDishAction(dish.date, dish.meal, first, dish.servings, rest), { quiet: true });
        if (!r.ok) { setError(r.message); return; }
        close(() => say({ text: `${dishes(also.length)} added to ${dish.meal}`, action: { label: "Undo", run: () => void run(() => undoPlannedAction(r.value), { done: "Undone" }) } }));
      }}>Add to {dish.meal}</Button>
    </div>
  );
}
/** P3 */
function Options({ dish, editable, step, setStep, setUsed }: { dish: Dish; editable: boolean; step: Step; setStep: (s: Step) => void; setUsed: (u: { used: UsedView; event: string }) => void }) {
  const close = useCloseSheet(), { run, say } = useMessages(), info = useAppInfo();
  const [n, setN] = useState(dish.servings), [error, setError] = useState(""), [go, busy] = useRun();
  if (step === "with") return <Complete dish={dish} />;
  if (step === "move") {
    return <PlanForm start={dish} button="Move" onSubmit={async (date, meal) => {
      const r = await run(() => movePlannedAction(dish.id, date, meal), { quiet: true });
      if (!r.ok) return r.message;
      close(() => say(`Moved to ${meal}, ${info.days.find((d) => d.date === date)?.label ?? date}`));
      return undefined;
    }} />;
  }
  const cooked = async () => {
    if (dish.cooked) { await run(() => cookPlannedAction(dish.id, false), { done: "Marked as not cooked", undo: () => cookPlannedAction(dish.id, true) }); return; }
    // With something of it at home, the next question is what was used, and Undo is there. Otherwise a message is enough.
    const r = await run(() => cookPlannedAction(dish.id, true), { done: (v) => (v && hasUses(v.used) ? undefined : `${dish.name} marked as cooked`), undo: () => cookPlannedAction(dish.id, false) });
    if (r.ok && r.value && hasUses(r.value.used)) setUsed(r.value);
  };
  const change = editable && !dish.unavailable;
  return (
    <div className="space-y-2">
      {dish.unavailable && <p>This recipe no longer fits your profile. Its ingredients aren’t in your shopping list.</p>}
      {change && <div className="space-y-2 pb-3"><Servings value={n} onChange={setN} /><FieldError>{error}</FieldError>
        {n !== dish.servings && <Button wide busy={busy} onClick={async () => { const r = await go(() => servePlannedAction(dish.id, n), { quiet: true }); if (r.ok) close(); else setError(r.message); }}>Save servings</Button>}</div>}
      <div><GoRow icon="cookbook" href={`/recipe/${dish.recipeId}`}>{dish.unavailable ? "See why" : "Open recipe"}</GoRow>
      {!dish.unavailable && <MenuRow icon="check" onClick={() => close(() => void cooked())}>{dish.cooked ? "Mark as not cooked" : "Mark as cooked"}</MenuRow>}
      {editable && <>
        {dish.canSwap && !dish.cooked && <MenuRow icon="shuffle" onClick={() => close(() => void run(() => tryAnotherAction(dish.id), { done: (v) => `${dish.name} changed to ${v.name}`, undo: (v) => undoChangedAction(v) }))}>Suggest another dish</MenuRow>}
        <GoRow icon="again" href={`/plan/choose?replace=${dish.id}`}>Choose a replacement</GoRow>
        {!dish.unavailable && dish.goesWith.length > 0 && <MenuRow icon="plus" hint={dish.goesWith.slice(0, 3).map((g) => g.name).join(", ")} onClick={() => setStep("with")}>Complete this meal</MenuRow>}
        {!dish.unavailable && <MenuRow icon="plan" onClick={() => setStep("move")}>Move to…</MenuRow>}
        <MenuRow icon="close" danger onClick={() => close(() => void run(() => removePlannedAction(dish.id), { done: `${dish.name} removed`, undo: (was) => undoRemovePlannedAction(was) }))}>Remove</MenuRow></>}</div>
    </div>
  );
}
function GoRow({ href, icon, children }: { href: string; icon: IconName; children: string }) {
  const close = useCloseSheet(), router = useRouter();
  return <MenuRow icon={icon} role="link" onClick={() => close(() => router.push(href))}>{children}</MenuRow>;
}

const dishes = (n: number) => `${n} dish${n === 1 ? "" : "es"}`;
/** PLN-10 */
function Repeat({ week, count }: { week: string; count: number }) {
  const [go, busy] = useRun();
  return <Button look="haldi" wide icon="again" busy={busy} className="mb-3" onClick={() => void go(() => repeatWeekAction(week), {
    done: (r) => `${dishes(r.added.length)} added${r.leftOut ? `. ${dishes(r.leftOut)} left out, because ${r.leftOut === 1 ? "it doesn’t" : "they don’t"} fit your profile` : ""}`, undo: (r) => undoPlannedAction(r.added),
  })}>Repeat last week ({dishes(count)})</Button>;
}

/** PLN-14 and PLN-16: shown while some dishes are only suggestions. */
function Suggested({ week, left }: { week: string; left: number }) {
  const [go, busy] = useRun(), router = useRouter(), list = `/plan/shopping?week=${week}`;
  return (
    <section aria-label="Your suggested plan" className="mb-3 rounded-card bg-haldi-soft p-4">
      <h2 className="text-title font-semibold">Here’s your suggested plan</h2>
      <p className="mt-1">{left ? <>Tap a lock to keep a dish. “Try others” changes only the {left === 1 ? "1 that isn’t" : `${left} that aren’t`} locked.</> : "You’ve locked every dish. Tap a lock to change one."}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button className="flex-1" busy={busy} onClick={async () => { const r = await go(() => keepWeekAction(week)); if (r.ok) router.push(list); }}>Keep and shop</Button>
        {left > 0 && <Button look="haldi" className="flex-1" busy={busy} onClick={() => void go(() => tryOthersAction(week), { done: (v) => `${dishes(v.added.length)} changed`, undo: (v) => undoChangedAction(v) })}>Try others</Button>}
      </div>
    </section>
  );
}
function Lock({ dish }: { dish: Dish }) {
  const [go, busy] = useRun();
  return <IconButton icon={dish.flexible ? "unlock" : "lock"} aria-pressed={!dish.flexible} aria-disabled={busy} label={`Keep ${dish.name}`} className={cx(dish.flexible ? "text-muted" : "bg-tint text-accent")} onClick={() => void go(() => keepPlannedAction(dish.id, dish.flexible))} />;
}

/** P1 */
export function WeekPlan({ days, editable, repeat = 0 }: { days: Day[]; editable: boolean; repeat?: number }) {
  const [open, setOpen] = useState<{ id: string; step: Step } | null>(null);
  const dish = open && days.flatMap((d) => d.meals.flatMap((m) => m.dishes)).find((d) => d.id === open.id);
  const [used, setUsed] = useState<{ used: UsedView; event: string } | null>(null);
  const start = days[0]!.date, { today } = useAppInfo();
  // Locks matter only while there is something left to change. Locking the last dish keeps them, so that it can be unlocked again.
  const swaps = editable ? days.flatMap((d) => d.meals.flatMap((m) => m.dishes)).filter((d) => !d.cooked && d.canSwap) : [], left = swaps.filter((d) => d.flexible).length;
  const [lockedIn, setLockedIn] = useState(""), locks = left > 0 || (lockedIn === start && swaps.length > 0);
  useEffect(() => { if (left > 0) setLockedIn(start); }, [left, start]);
  useEffect(() => {
    // Opens on today (PLN-01), unless coming back to where the person was.
    if (isRestoring() || window.location.hash) return;
    document.querySelector("[data-today]")?.scrollIntoView({ block: "start" });
  }, [start]);
  return (
    <>
      {locks && <Suggested week={start} left={left} />}
      {repeat > 0 && <Repeat week={start} count={repeat} />}
      <nav aria-label="Days" className="sticky top-0 z-5 -mx-4 flex border-b border-line bg-surface px-2 py-2">{days.map((d) => { const n = d.meals.reduce((s, m) => s + m.dishes.length, 0); return (
        <JumpLink key={d.date} to={`day-${d.date}`} aria-current={d.isToday ? "date" : undefined} className={cx("flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center rounded-control leading-tight", d.isToday && "bg-haldi font-semibold")}>
          <span className="text-day">{d.short}</span>{" "}<span className="text-date font-semibold">{d.number}</span><span aria-hidden="true" className={cx("mt-1 size-1.5 rounded-round", n > 0 && "bg-accent")} />{n > 0 && <span className="sr-only">, {dishes(n)}</span>}</JumpLink>); })}</nav>
      {days.map((d) => (
        <section key={d.date} id={`day-${d.date}`} aria-label={d.label} data-today={d.isToday || undefined} className="pt-7">
          <h2 className="text-title font-semibold">{d.isToday ? `Today, ${d.label}` : d.label}</h2>
          {d.meals.map((m) => (
            <div key={m.meal} className="border-b border-line py-1.5 last:border-0">
              <div className="flex flex-wrap items-center justify-between"><h3 className="text-muted">{m.label}</h3>
                {editable && !m.full && <Link href={`/plan/choose?date=${d.date}&meal=${m.meal}`} aria-label={`Add to ${m.label.toLowerCase()}, ${d.label}`} className="inline-flex min-h-11 items-center gap-1 px-2 font-semibold text-accent"><Icon name="plus" className="size-5" />Add</Link>}
                {editable && m.full && <span className="text-small text-muted">Full (4 dishes)</span>}</div>
              {m.dishes.length > 0 ? <ul>{m.dishes.map((x) => (
                <li key={x.id} className="flex items-center gap-1"><button type="button" aria-haspopup="dialog" className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-1.5 text-left" onClick={() => setOpen({ id: x.id, step: "menu" })}>
                  <Photo of={x.picture} zoom width="3rem" className={cx("size-12 rounded-round", x.unavailable && "grayscale")} />
                  <span className={cx("min-w-0 flex-1 font-semibold", x.unavailable && "text-muted line-through")}>{x.name}</span>
                  {x.unavailable ? <Tag>Unavailable</Tag> : x.cooked ? <Tag tone="leaf">Cooked</Tag> : <span className="text-small text-muted">Serves {x.servings}</span>}<Icon name="more" className="size-5 text-muted" /></button>{locks && x.canSwap && !x.cooked && <Lock dish={x} />}</li>))}</ul>
                : !editable && <p className="pb-2">Nothing planned</p>}
              {d.date >= today && m.dishes.filter((x) => !x.cooked && !x.unavailable).length > 1 && <Link href={`/plan/cook?date=${d.date}&meal=${m.meal}`} prefetch={false} aria-label={`Cook together: ${m.label.toLowerCase()}, ${d.label}`} className={textLink}>Cook together</Link>}
            </div>))}
        </section>))}
      <Sheet open={Boolean(dish)} onClose={() => setOpen(null)} title={dish ? (open.step === "move" ? `Move ${dish.name}` : open.step === "with" ? "Complete this meal" : dish.name) : ""}>{dish && <Options dish={dish} editable={editable} step={open.step} setUsed={setUsed} setStep={(step) => setOpen({ ...open, step })} />}</Sheet>
      <Sheet open={used !== null} onClose={() => setUsed(null)} title="What did you use?">{used && <Used of={used.used} event={used.event} />}</Sheet>
    </>
  );
}

/** P2 rows */
export function Choose({ cards, date, meal, replace }: { cards: (Card & { unavailable?: boolean })[]; date: string; meal: string; replace?: string }) {
  const goBack = useReturnTo(), { servings } = useAppInfo(), [go, busy] = useRun();
  const pick = async (c: Card) => {
    const r = await go<unknown>(() => (replace ? replacePlannedAction(replace, c.id) : planDishAction(date, meal, c.id, servings)), { done: replace ? `Replaced with ${c.name}` : `${c.name} added to ${meal}` });
    if (r.ok) goBack("/plan", `/plan?week=${date}#day-${date}`);
  };
  return <><h2 className="sr-only">Recipes to choose from</h2><ul className={cx("mt-5", cardGrid)}>{cards.map((c) => <li key={c.id} className={cardRow}><RecipeCard card={c}>{c.unavailable ? <p className="text-small">Doesn’t fit your profile any more.</p> : <Button look="second" wide busy={busy} aria-label={`${replace ? "Use this instead" : `Add to ${meal}`}: ${c.name}`} onClick={() => void pick(c)}>{replace ? "Use this instead" : `Add to ${meal}`}</Button>}</RecipeCard></li>)}</ul></>;
}
