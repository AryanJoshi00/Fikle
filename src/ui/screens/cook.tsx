"use client";
import { useEffect, useRef, useState } from "react";
import { stepTimers } from "@/domain/timers";
import { BackButton, useBack } from "@/ui/navigation";
import { Button, Notice, Row } from "@/ui/parts";
import { Sheet } from "@/ui/sheet";
import { RunningTimers, StartTimers, useTimers } from "@/ui/timers";

export interface CookView { id: string; name: string; serves: number; draft: boolean; method: string[]; safetyNotes: string[]; ingredients: { amount: string; name: string; note: string }[] }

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
  const back = `/recipe/${v.id}`, leave = useBack(back);
  return (
    <>
      <header className="sticky top-0 z-10 -mx-4 flex min-h-14 items-center gap-1 border-b border-line bg-surface px-2 py-1">
        <BackButton fallback={back} /><h1 className="min-w-0 flex-1 text-title font-semibold">{v.name}</h1>
        <Button look="quiet" aria-haspopup="dialog" onClick={() => setList(true)}>Ingredients</Button>
      </header>
      <div className="mt-6 space-y-4">
        {step === 0 && v.draft && <Notice><p><strong>Draft recipe.</strong> Its steps and allergens haven’t been checked yet.</p></Notice>}
        {step === 0 && v.safetyNotes.map((s) => <Notice key={s}><p>{s}</p></Notice>)}
        <div ref={text} tabIndex={-1} aria-live="polite" className="outline-none">
          <h2 className="text-muted">Step {step + 1} of {last + 1}</h2>
          <p className="mt-2 text-heading">{v.method[step]}</p>
        </div>
        <StartTimers of={stepTimers(v.method[step]!)} step={step + 1} use={timers} />
        {/* The words above already say which step it is, so screen readers skip the bar. */}
        <div aria-hidden="true" className="h-2 overflow-hidden rounded-round bg-soft"><div className="h-full bg-accent" style={{ width: `${((step + 1) / (last + 1)) * 100}%` }} /></div>
        {on && <p className="text-small text-muted">Your screen will stay on.</p>}
      </div>
      <div className="sticky bottom-(--dock) z-5 -mx-4 mt-8 border-t border-line bg-surface px-4 py-3">
        <RunningTimers use={timers} />
        <div className="flex flex-wrap gap-2"><Button look="second" className="flex-1" disabled={step === 0} onClick={() => go(step - 1)}>Back a step</Button>
        {step < last ? <Button className="flex-1" onClick={() => go(step + 1)}>Next step</Button>
          : <Button className="flex-1" onClick={() => { save(0); timers.clear(); leave(); }}>Finish</Button>}</div>
      </div>
      <Sheet open={list} onClose={() => setList(false)} title={`Ingredients for ${v.serves}`}>
        <ul>{v.ingredients.map((l, i) => <Row key={i}><p className="py-2"><strong>{l.amount}</strong> {l.name}{l.note && <span className="text-muted">, {l.note}</span>}</p></Row>)}</ul>
      </Sheet>
    </>
  );
}
