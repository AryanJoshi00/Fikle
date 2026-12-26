"use client";
import { useEffect, useRef, useState } from "react";
import { stepTimers } from "@/domain/timers";
import { BackButton, useBack } from "@/ui/navigation";
import { cookedAction, cookPlannedAction } from "@/actions/food";
import type { UsedView } from "@/domain/using";
import type { Cooked } from "@/server/service";
import type { RecipeView } from "@/server/views";
import { useRun } from "@/ui/messages";
import { Button, ButtonLink, cx, Empty, FieldError, Notice, Row } from "@/ui/parts";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { hasUses, Rate, Used } from "./recipe";
import { RunningTimers, StartTimers, useTimers } from "@/ui/timers";

export interface CookView {
  id: string; name: string; serves: number; draft: boolean; method: string[]; safetyNotes: string[]; ingredients: { amount: string; name: string; note: string }[]; rating: RecipeView["rating"]; myNote: string;
  /** Its place in the plan, when a whole meal is being cooked. */ entry?: string;
}

/** A step is remembered for a few hours, not until tomorrow. */
const KEEP = 4 * 3_600_000;

/** Keeps the screen on while cooking, on phones that allow it. Phones drop it when you leave the app, so ask again on return. */
function useScreenOn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, gone = false;
    const ask = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (gone) { void l.release(); return; }
        lock = l; setOn(true); l.addEventListener("release", () => setOn(false));
      } catch { /* Not allowed, for example to save battery. Cooking works without it. */ }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => { gone = true; document.removeEventListener("visibilitychange", ask); void lock?.release().catch(() => {}); };
  }, []);
  return on;
}

/** One piece for each step. The words say which step it is, so screen readers skip this. */
const Steps = ({ at, of }: { at: number; of: number }) => <div aria-hidden="true" className="flex gap-1">{Array.from({ length: of }, (_, i) => <span key={i} className={cx("h-1.5 flex-1 rounded-round transition-colors duration-300", i <= at ? "bg-haldi" : "bg-tint")} />)}</div>;
/** The last tap of cooking is the best moment to ask, and it saves looking for the button on the recipe page. */
function Done({ v, onCooked, leave }: { v: CookView; onCooked: (cooked: Cooked | undefined) => void; leave: () => void }) {
  const close = useCloseSheet(), [go, busy] = useRun(), [error, setError] = useState("");
  return (
    <div className="space-y-3"><p>We’ll keep it in your cooking history and suggest something else for a week.</p><FieldError>{error}</FieldError>
      <Button wide busy={busy} onClick={async () => { const r = await go<Cooked | undefined>(() => (v.entry ? cookPlannedAction(v.entry, true) : cookedAction(v.id, v.serves)), { quiet: true }); if (r.ok) onCooked(r.value); else setError(r.message); }}>Yes, I cooked this</Button>
      <Button wide look="second" onClick={() => close(leave)}>No, just finish</Button></div>
  );
}
const stepKey = (id: string) => `fickle-step-${id}`;
function savedStep(v: CookView): number {
  try { const [n, at] = (sessionStorage.getItem(stepKey(v.id)) ?? "").split(" ").map(Number); if (n && at && Number.isInteger(n) && n > 0 && n < v.method.length && Date.now() - at < KEEP) return n; } catch { /* storage switched off */ }
  return 0;
}
/**
 * R7: one step at a time. It needs no connection once open, and remembers the step if the phone reloads the page.
 * With several dishes (PLN-12) each keeps its own step, and every timer goes on whichever dish is open.
 */
export function CookScreen({ dishes, back }: { dishes: CookView[]; back: string }) {
  // Marking a dish as cooked refreshes the page underneath. What was being cooked must not change because of that.
  const [all] = useState(dishes), [finished, setFinished] = useState<string[]>([]), [open, setOpen] = useState(dishes[0]?.id), [steps, setSteps] = useState<Record<string, number>>({});
  const [list, setList] = useState(false), [end, setEnd] = useState<"ask" | { event: string; used: UsedView } | { used: UsedView } | null>(null);
  const on = useScreenOn(), timers = useTimers(), text = useRef<HTMLDivElement>(null), leave = useBack(back);
  useEffect(() => { setSteps(Object.fromEntries(all.map((d) => [d.id, savedStep(d)]))); }, [all]);
  const left = all.filter((d) => !finished.includes(d.id)), v = left.find((d) => d.id === open) ?? left[0] ?? all.at(-1);
  if (!v) return <Empty title="Nothing left to cook" action={<ButtonLink href="/plan">Go to my plan</ButtonLink>}>Every dish in this meal is cooked, or it no longer fits your profile.</Empty>;
  const step = steps[v.id] ?? 0, last = v.method.length - 1;
  const save = (n: number) => { try { if (n) sessionStorage.setItem(stepKey(v.id), `${n} ${Date.now()}`); else sessionStorage.removeItem(stepKey(v.id)); } catch { /* storage switched off */ } };
  const show = () => { window.scrollTo(0, 0); text.current?.focus({ preventScroll: true }); };
  const go = (n: number) => { setSteps({ ...steps, [v.id]: n }); show(); save(n); };
  const done = () => {
    save(0); timers.clear(v.id);
    const next = left.find((d) => d.id !== v.id);
    if (!next) { leave(); return; }
    setFinished([...finished, v.id]); setOpen(next.id); show();
  };
  const cooked = (c: Cooked | undefined) => { if (c) setEnd(c); else done(); };
  return (
    <div className="night -mx-4 -mb-[calc(var(--dock)+2rem)] flex min-h-dvh flex-col bg-surface px-4 pb-(--dock) text-ink">
      <header className="sticky top-0 z-10 -mx-4 flex min-h-16 short:static flex-wrap items-center justify-end gap-x-1 bg-surface px-2 py-1.5">
        <BackButton fallback={back} /><h1 className="min-w-1/3 flex-1 text-title font-semibold">{v.name}</h1>
        <Button look="quiet" aria-haspopup="dialog" onClick={() => setList(true)}>Ingredients</Button>
      </header>
      {all.length > 1 && <nav aria-label="Dishes in this meal"><ul className="mb-3 flex flex-wrap gap-2">{all.map((d) => (
        <li key={d.id}><Button look={d.id === v.id ? "main" : "second"} disabled={finished.includes(d.id)} {...(d.id === v.id ? { "aria-current": "true" as const } : {})} onClick={() => { setOpen(d.id); show(); }}>
          {d.name}<span className="font-normal">{finished.includes(d.id) ? "done" : `${(steps[d.id] ?? 0) + 1} of ${d.method.length}`}</span></Button></li>))}</ul></nav>}
      <div className="mt-2 flex-1 space-y-6 short:space-y-3">
        <Steps at={step} of={last + 1} />
        {step === 0 && v.draft && <Notice><p><strong>Draft recipe.</strong> Its steps and allergens haven’t been checked yet.</p></Notice>}
        {step === 0 && v.safetyNotes.map((s) => <Notice key={s}><p>{s}</p></Notice>)}
        {step === 0 && v.myNote && <Notice icon="cookbook"><p className="font-semibold">Your note</p><p className="wrap-anywhere whitespace-pre-line">{v.myNote}</p></Notice>}
        {/* Receives focus with each step, which is what makes screen readers read it. */}
        <div ref={text} tabIndex={-1} className="outline-none">
          <h2 className="font-semibold text-haldi">Step {step + 1} of {last + 1}</h2>
          <p key={`${v.id} ${step}`} className="mt-3 animate-rise text-heading leading-snug">{v.method[step]}</p>
        </div>
        <StartTimers of={stepTimers(v.method[step]!)} step={step + 1} dish={v} use={timers} />
        {on && <p className="text-small text-muted">Your screen will stay on.</p>}
      </div>
      <div className="sticky bottom-(--dock) z-5 -mx-4 mt-8 border-t border-line bg-surface px-4 py-3 short:py-1.5">
        <RunningTimers use={timers} dish={v} />
        <div className="flex flex-wrap gap-2"><Button look="second" className="flex-1" disabled={step === 0} onClick={() => go(step - 1)}>Back a step</Button>
        {step < last ? <Button className="flex-1" onClick={() => go(step + 1)}>Next step</Button>
          : <Button className="flex-1" aria-haspopup="dialog" onClick={() => setEnd("ask")}>Finish</Button>}</div>
      </div>
      <Sheet open={list} onClose={() => setList(false)} title={`Ingredients for ${v.serves}`}>
        <ul>{v.ingredients.map((l, i) => <Row key={i}><p className="py-2"><strong>{l.amount}</strong> {l.name}{l.note && <span className="text-muted">, {l.note}</span>}</p></Row>)}</ul>
      </Sheet>
      {/* Once it is marked as cooked, every way of closing this ends the cooking. Otherwise Finish would count it again. */}
      <Sheet open={end !== null} onClose={() => { setEnd(null); if (end !== "ask") setTimeout(done); }} title={end === "ask" ? "Did you cook it?" : end && !("event" in end) ? "What did you use?" : `Rate ${v.name}`}>
        {end === "ask" && <Done v={v} onCooked={cooked} leave={done} />}
        {end !== null && typeof end === "object" && "event" in end && <Rate v={v} event={end.event} next={hasUses(end.used) ? () => setEnd({ used: end.used }) : undefined} />}
        {end !== null && typeof end === "object" && !("event" in end) && <Used of={end.used} />}
      </Sheet>
    </div>
  );
}
