"use client";
import { useEffect, useRef, useState } from "react";
import { stepTimers } from "@/domain/timers";
import { BackButton, useBack } from "@/ui/navigation";
import { cookedAction } from "@/actions/food";
import type { RecipeView } from "@/server/views";
import { useRun } from "@/ui/messages";
import { Button, cx, FieldError, Notice, Row } from "@/ui/parts";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { Rate, Used } from "./recipe";
import { RunningTimers, StartTimers, useTimers } from "@/ui/timers";

export interface CookView { id: string; name: string; serves: number; draft: boolean; method: string[]; safetyNotes: string[]; ingredients: { amount: string; name: string; note: string }[]; rating: RecipeView["rating"]; couldUseUp: RecipeView["couldUseUp"] }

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
function Done({ id, onCooked, leave }: { id: string; onCooked: (event: string) => void; leave: () => void }) {
  const close = useCloseSheet(), [go, busy] = useRun(), [error, setError] = useState("");
  return (
    <div className="space-y-3"><p>We’ll keep it in your cooking history and suggest something else for a week.</p><FieldError>{error}</FieldError>
      <Button wide busy={busy} onClick={async () => { const r = await go(() => cookedAction(id), { quiet: true }); if (r.ok) onCooked(r.value); else setError(r.message); }}>Yes, I cooked this</Button>
      <Button wide look="second" onClick={() => close(leave)}>No, just finish</Button></div>
  );
}
/** R7: one step at a time. It needs no connection once open, and remembers the step if the phone reloads the page. */
export function CookScreen({ v }: { v: CookView }) {
  const key = `fickle-step-${v.id}`, last = v.method.length - 1;
  const [step, setStep] = useState(0), [list, setList] = useState(false), on = useScreenOn(), timers = useTimers(`fickle-timers-${v.id}`), text = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try { const [n, at] = (sessionStorage.getItem(key) ?? "").split(" ").map(Number); if (n && at && Number.isInteger(n) && n > 0 && n <= last && Date.now() - at < KEEP) setStep(n); } catch { /* storage switched off */ }
  }, [key, last]);
  const save = (n: number) => { try { if (n) sessionStorage.setItem(key, `${n} ${Date.now()}`); else sessionStorage.removeItem(key); } catch { /* storage switched off */ } };
  const go = (n: number) => {
    setStep(n); window.scrollTo(0, 0); text.current?.focus({ preventScroll: true }); save(n);
  };
  const back = `/recipe/${v.id}`, leave = useBack(back), [end, setEnd] = useState<"ask" | { event: string } | "used" | null>(null);
  const done = () => { save(0); timers.clear(); leave(); };
  return (
    <div className="night -mx-4 -mb-[calc(var(--dock)+2rem)] flex min-h-dvh flex-col bg-surface px-4 pb-(--dock) text-ink">
      <header className="sticky top-0 z-10 -mx-4 flex min-h-16 flex-wrap items-center justify-end gap-x-1 bg-surface px-2 py-1.5">
        <BackButton fallback={back} /><h1 className="min-w-1/3 flex-1 text-title font-semibold">{v.name}</h1>
        <Button look="quiet" aria-haspopup="dialog" onClick={() => setList(true)}>Ingredients</Button>
      </header>
      <div className="mt-2 flex-1 space-y-6">
        <Steps at={step} of={last + 1} />
        {step === 0 && v.draft && <Notice><p><strong>Draft recipe.</strong> Its steps and allergens haven’t been checked yet.</p></Notice>}
        {step === 0 && v.safetyNotes.map((s) => <Notice key={s}><p>{s}</p></Notice>)}
        {/* Receives focus with each step, which is what makes screen readers read it. */}
        <div ref={text} tabIndex={-1} className="outline-none">
          <h2 className="font-semibold text-haldi">Step {step + 1} of {last + 1}</h2>
          <p key={step} className="mt-3 animate-rise text-heading leading-snug">{v.method[step]}</p>
        </div>
        <StartTimers of={stepTimers(v.method[step]!)} step={step + 1} use={timers} />
        {on && <p className="text-small text-muted">Your screen will stay on.</p>}
      </div>
      <div className="sticky bottom-(--dock) z-5 -mx-4 mt-8 border-t border-line bg-surface px-4 py-3">
        <RunningTimers use={timers} />
        <div className="flex flex-wrap gap-2"><Button look="second" className="flex-1" disabled={step === 0} onClick={() => go(step - 1)}>Back a step</Button>
        {step < last ? <Button className="flex-1" onClick={() => go(step + 1)}>Next step</Button>
          : <Button className="flex-1" aria-haspopup="dialog" onClick={() => setEnd("ask")}>Finish</Button>}</div>
      </div>
      <Sheet open={list} onClose={() => setList(false)} title={`Ingredients for ${v.serves}`}>
        <ul>{v.ingredients.map((l, i) => <Row key={i}><p className="py-2"><strong>{l.amount}</strong> {l.name}{l.note && <span className="text-muted">, {l.note}</span>}</p></Row>)}</ul>
      </Sheet>
      {/* Once it is marked as cooked, every way of closing this ends the cooking. Otherwise Finish would count it again. */}
      <Sheet open={end !== null} onClose={() => { setEnd(null); if (end !== "ask") setTimeout(done); }} title={end === "ask" ? "Did you cook it?" : end === "used" ? "What did you use up?" : `Rate ${v.name}`}>
        {end === "ask" && <Done id={v.id} onCooked={(event) => setEnd({ event })} leave={done} />}
        {end !== null && typeof end === "object" && <Rate v={v} event={end.event} next={v.couldUseUp.length ? () => setEnd("used") : undefined} />}
        {end === "used" && <Used items={v.couldUseUp} />}
      </Sheet>
    </div>
  );
}
