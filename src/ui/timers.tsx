"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { clockText, type StepTimer } from "@/domain/timers";
import { Icon } from "./icons";
import { Button, IconButton } from "./parts";

interface Running { id: string; minutes: number; step: number; endsAt: number; recipe: string; dish: string }
/** What is being cooked. A timer remembers it, because several dishes can be on the go. */
export interface OnTheGo { id: string; name: string }
const KEY = "fickle-timers";
export const minutesLabel = (n: number) => (n >= 60 && n % 60 === 0 ? `${n / 60} hour` : `${n} min`);
/** Rings for a minute at most. The words stay until someone taps Stop. */
const RING_FOR = 60_000, KEEP = 4 * 3_600_000;

/**
 * Cooking timers. They follow the clock and not a count, so a busy or reloaded page never makes them late.
 * Every cooking page shares them, so the dal still rings after moving on to the sabzi (PLN-12).
 */
export function useTimers() {
  const [timers, setTimers] = useState<Running[]>([]), [now, setNow] = useState(0), audio = useRef<AudioContext | null>(null);
  const change = useCallback((next: (t: Running[]) => Running[]) => {
    setNow(Date.now());
    setTimers((old) => {
      const all = next(old);
      try { if (all.length) sessionStorage.setItem(KEY, JSON.stringify(all)); else sessionStorage.removeItem(KEY); } catch { /* storage switched off */ }
      return all;
    });
  }, []);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
      if (Array.isArray(saved)) change(() => (saved as Running[]).filter((t) => typeof t?.id === "string" && Number.isFinite(t.minutes) && Number.isFinite(t.step) && typeof t.recipe === "string" && typeof t.dish === "string" && t.endsAt > Date.now() - KEEP));
    } catch { /* nothing usable was saved */ }
  }, [change]);

  const running = timers.length > 0;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    // Phones allow sound only after a tap. This also covers a page that was reloaded.
    const unlock = () => { try { audio.current ??= new AudioContext(); void audio.current.resume(); } catch { /* no sound on this phone */ } };
    unlock(); document.addEventListener("pointerdown", unlock);
    return () => { clearInterval(t); document.removeEventListener("pointerdown", unlock); };
  }, [running]);
  useEffect(() => () => { void audio.current?.close().catch(() => {}); audio.current = null; }, []);

  const ringing = timers.some((t) => t.endsAt <= now && now - t.endsAt < RING_FOR);
  useEffect(() => {
    if (!ringing) return;
    const ring = () => {
      try { navigator.vibrate?.([300, 150, 300]); } catch { /* not allowed */ }
      const a = audio.current;
      if (a?.state !== "running") return;
      for (const i of [0, 1, 2]) {
        const o = a.createOscillator(), g = a.createGain(), at = a.currentTime + i * 0.3;
        o.frequency.value = 880; g.gain.setValueAtTime(0.3, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
        o.connect(g).connect(a.destination); o.start(at); o.stop(at + 0.25);
      }
    };
    ring();
    const t = setInterval(ring, 3000);
    return () => { clearInterval(t); try { navigator.vibrate?.(0); } catch { /* not allowed */ } };
  }, [ringing]);

  return {
    timers, now,
    start: (t: StepTimer, step: number, of: OnTheGo) => change((old) => { const id = timerId(of, step, t); return [...old.filter((x) => x.id !== id), { id, minutes: t.minutes, step, recipe: of.id, dish: of.name, endsAt: Date.now() + t.minutes * 60_000 }]; }),
    more: (id: string) => change((old) => old.map((t) => (t.id === id ? { ...t, endsAt: Date.now() + 60_000 } : t))),
    stop: (id: string) => change((old) => old.filter((t) => t.id !== id)),
    /** Finishing one dish leaves the timers of the others alone. */
    clear: (recipe: string) => change((old) => old.filter((t) => t.recipe !== recipe)),
  };
}
export type Timers = ReturnType<typeof useTimers>;
const timerId = (of: OnTheGo, step: number, t: StepTimer) => `${of.id}-${step}-${t.minutes}`;

/** The times in the step on screen, each started by a tap. */
export function StartTimers({ of, step, dish, use }: { of: StepTimer[]; step: number; dish: OnTheGo; use: Timers }) {
  const free = of.filter((t) => !use.timers.some((x) => x.id === timerId(dish, step, t)));
  if (!free.length) return null;
  return (
    <div>
      <div className="flex flex-wrap gap-2">{free.map((t) => <Button key={t.minutes} look="second" icon="clock" onClick={() => use.start(t, step, dish)}>Start {minutesLabel(t.minutes)} timer</Button>)}</div>
      {free.some((t) => t.upTo) && <p className="mt-2 text-small text-muted">Set to the shorter time, so you can check early.</p>}
    </div>
  );
}
/** Every timer that is going, whichever step or dish is open. One for another dish says which. */
export function RunningTimers({ use, dish }: { use: Timers; dish: OnTheGo }) {
  if (!use.timers.length) return null;
  return (
    <div className="mb-3">
      <ul className="space-y-2">{use.timers.map((t) => {
        const over = t.endsAt <= use.now, step = `tep ${t.step}${t.recipe === dish.id ? "" : `, ${t.dish}`}`, name = `${minutesLabel(t.minutes)} timer, s${step}`;
        return (
          <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-control bg-tint py-1 pr-1 pl-4">
            <Icon name="clock" className="size-5" />
            {over ? <p role="alert" className="min-w-0 flex-1 py-2 font-semibold">Time’s up: {name}</p>
              : <p className="min-w-0 flex-1 py-2"><span role="timer" aria-label={`${name}, time left`} className="text-title font-semibold tabular-nums">{clockText((t.endsAt - use.now) / 1000)}</span> <span className="text-small text-muted">S{step}</span></p>}
            {over && <Button look="quiet" aria-label={`+1 min for the ${name}`} onClick={() => use.more(t.id)}>+1 min</Button>}
            {over ? <Button look="second" aria-label={`Stop the ${name}`} onClick={() => use.stop(t.id)}>Stop</Button> : <IconButton icon="close" label={`Cancel the ${name}`} onClick={() => use.stop(t.id)} />}
          </li>);
      })}</ul>
      <p className="mt-1 text-small text-muted">Keep this page open to hear the timer.</p>
    </div>
  );
}
