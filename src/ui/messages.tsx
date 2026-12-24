"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Result } from "./result";
import { IconButton } from "./parts";

/** Short messages at the bottom, with Undo or Try again (HOM-08, QLT-10), and one way to run every change. */
interface Message { text: string; action?: { label: string; run: () => void } }
export interface RunOptions<T> {
  /** Said when it worked. */
  done?: string | ((value: T) => string | undefined);
  /** Offers Undo for 5 seconds. */
  undo?: (value: T) => Promise<Result>;
  /** Leave the problem to the caller, which shows it next to the form. */
  quiet?: boolean;
}
type Run = <T>(call: () => Promise<Result<T>>, o?: RunOptions<T>) => Promise<Result<T>>;
const Context = createContext<{ say: (m: Message | string) => void; run: Run } | null>(null);
export const useMessages = () => { const c = useContext(Context); if (!c) throw new Error("Messages are missing"); return c; };

export const NO_CONNECTION = "No connection. Your change wasn’t saved.";

export function Messages({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<(Message & { n: number }) | null>(null);
  const [held, setHeld] = useState(false);
  const count = useRef(0);
  const say = useCallback((m: Message | string) => setMessage({ ...(typeof m === "string" ? { text: m } : m), n: ++count.current }), []);

  const run = useCallback<Run>(async (call, o = {}) => {
    let r;
    try { r = await call(); } catch {
      // The request never arrived or the answer was lost. What was typed or chosen stays on screen.
      r = { ok: false as const, message: NO_CONNECTION };
      if (!o.quiet) say({ text: r.message, action: { label: "Try again", run: () => void run(call, o) } });
      return r;
    }
    if (!r.ok) {
      if (r.signedOut) window.location.assign(`/signin?next=${encodeURIComponent(location.pathname + location.search)}`);
      else if (!o.quiet) say(r.message);
      return r;
    }
    const { value } = r, { undo } = o;
    const text = typeof o.done === "function" ? o.done(value) : o.done;
    if (text) say(undo ? { text, action: { label: "Undo", run: () => void run(() => undo(value), { done: "Undone" }) } } : text);
    return r;
  }, [say]);

  // Safari does not focus a button when it is tapped, so a closing sheet would not know where to return to (QLT-05).
  useEffect(() => {
    const focus = (e: MouseEvent) => { const b = (e.target as Element | null)?.closest?.("button"); if (b && !b.contains(document.activeElement)) b.focus({ preventScroll: true }); };
    document.addEventListener("click", focus, true);
    return () => document.removeEventListener("click", focus, true);
  }, []);

  // Five seconds, but never while someone is reaching for the button.
  useEffect(() => {
    if (!message || held) return;
    const t = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(t);
  }, [message, held]);

  const value = useMemo(() => ({ say, run }), [say, run]);
  return (
    <Context value={value}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabs-height)+env(safe-area-inset-bottom)+0.5rem)] z-20 mx-auto max-w-(--app-width) px-3">
        {message && (
          <div key={message.n} className="pointer-events-auto flex items-center gap-2 animate-rise rounded-control bg-accent py-1 pr-1 pl-4 text-on-accent shadow-float"
            onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
            <p className="min-w-0 flex-1 py-2">{message.text}</p>
            {message.action && <button type="button" className="min-h-11 px-3 font-semibold text-haldi underline underline-offset-4 outline-on-accent!" onClick={() => { const a = message.action!; setMessage(null); setHeld(false); a.run(); }}>{message.action.label}</button>}
            <IconButton icon="close" label="Close message" className="outline-on-accent!" onClick={() => { setMessage(null); setHeld(false); }} />
          </div>
        )}
      </div>
    </Context>
  );
}

/** Runs one change at a time and says whether it is still running. */
export function useRun() {
  const { run } = useMessages();
  const [busy, setBusy] = useState(false);
  const going = useRef(false);
  const go = useCallback(async <T,>(call: () => Promise<Result<T>>, o?: RunOptions<T>): Promise<Result<T>> => {
    if (going.current) return { ok: false, message: "" };
    going.current = true; setBusy(true);
    try { return await run(call, o); } finally { going.current = false; setBusy(false); }
  }, [run]);
  return [go, busy] as const;
}
