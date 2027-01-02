"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { swipeAction } from "@/actions/food";
import type { SwipeCard } from "@/server/views";
import { Icon, type IconName } from "@/ui/icons";
import { useMessages } from "@/ui/messages";
import { Seen, Top } from "@/ui/navigation";
import { Button, ButtonLink, cx, DietTag, Empty, Photo, Reason, Tag } from "@/ui/parts";
import { AddToPlan, Ahead, Draft } from "@/ui/recipes";
import type { Result } from "@/ui/result";
import { Sheet } from "@/ui/sheet";

type Choice = "like" | "pass" | "never";
interface Done { card: SwipeCard; choice: Choice; /** What to say about it, once a reason is given. */ said?: string }
/** What the server said, so that Undo takes back exactly what this answer changed. */
interface Before { added?: boolean; was?: unknown }
interface Answers { done: Done[]; /** Asked for next, by "Something similar" or Undo. Whole cards, because a list loaded since may leave them out. */ first: SwipeCard[]; /** Taken out of the Cookbook again, whatever a card loaded earlier says. */ out: string[] }
interface Place { stamp: string; now: Answers; draw?: (() => void) | undefined; /** The order they were first shown in, so the top card never changes by itself. */ order: string[]; before: Map<string, Before>;
  /** One change after another, so that Undo always comes after what it undoes. */ line: Promise<unknown>; waiting: number }
/** Kept while the app is open, so that looking at a recipe and coming back carries on where it was, even with a change still on its way. */
let kept: Place | undefined;

const REASONS = [
  ["not_in_the_mood", "Not in the mood", "It’ll be back tomorrow."], ["too_difficult", "Too complicated", "We’ll suggest simpler dishes."],
  ["already_made", "Made it recently", "It’ll be back in 7 days."], ["never", "Don’t like this dish", "We won’t suggest it again."],
] as const;
const FAR = 90;

/** What someone needs to decide, and nothing else (NOW-02). */
function Face({ c }: { c: SwipeCard }) {
  const times = [["Prep", c.prep], ["Cook", c.cook], ...(c.waiting ? [["Waiting", c.waiting]] : []), ["Total", c.total]] as [string, string][];
  return (
    <>
      <div className="relative min-h-36 flex-1"><Photo of={c} eager className="absolute! inset-0 size-full" />{c.draft && <span className="absolute bottom-2 left-3"><Draft /></span>}</div>
      <div className="px-4 pt-3 pb-4">
        <h2 className="text-heading font-semibold">{c.name}</h2>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-small"><span>{c.cuisine}</span><DietTag>{c.diet}</DietTag>{c.saved && <Tag>In your Cookbook</Tag>}</p>
        <dl className="mt-2.5 flex flex-wrap justify-between gap-x-3 gap-y-1 border-y border-line py-2">{times.map(([k, t]) => <div key={k}><dt className="text-small text-muted">{k}</dt><dd className={cx("font-semibold", k === "Total" && "text-accent")}>{t}</dd></div>)}</dl>
        {c.ahead && <p className="mt-2"><Ahead>{`${c.ahead} first`}</Ahead></p>}
        <p className="mt-2 text-small"><strong className="text-leaf">{c.have ? `You have ${c.have}` : "None at home yet"}</strong>{c.missing.length ? `, ${c.missing.length} to buy: ${c.missing.slice(0, 3).join(", ")}${c.missing.length > 3 ? ` and ${c.missing.length - 3} more` : ""}` : ". Nothing to buy"}</p>
        {c.nutrition && <p className="text-small text-muted">{c.nutrition}</p>}
        {c.reason && !/ingredients? you have/.test(c.reason) && <p className="mt-1.5"><Reason>{c.reason}</Reason></p>}
      </div>
    </>
  );
}
const face = "flex min-h-full flex-col overflow-hidden rounded-sheet border border-line bg-surface shadow-float";

/** The top card. It follows the finger, and a tap opens the recipe. Everything it does also has a button (NOW-04). */
function Front({ c, decide }: { c: SwipeCard; decide: (to: "like" | "pass", from: number) => void }) {
  const [x, setX] = useState(0), quiet = useRef<ReturnType<typeof setTimeout>>(undefined), start = useRef<{ x: number; y: number; id: number; moving: boolean } | null>(null), dragged = useRef(false);
  const down = (e: PointerEvent) => { if (!e.isPrimary || (e.pointerType === "mouse" && e.button)) return; start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moving: false }; clearTimeout(quiet.current); dragged.current = false; };
  // Only the click that comes straight after a drag is ignored.
  const settle = () => { start.current = null; quiet.current = setTimeout(() => { dragged.current = false; }, 50); };
  const move = (e: PointerEvent<HTMLElement>) => {
    const s = start.current; if (s?.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    if (!s.moving) { if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - s.y)) return; s.moving = true; dragged.current = true; e.currentTarget.setPointerCapture(e.pointerId); }
    setX(dx);
  };
  const up = (e: PointerEvent) => { const s = start.current; if (s?.id !== e.pointerId) return; settle(); const dx = s.moving ? e.clientX - s.x : 0; if (Math.abs(dx) > FAR) decide(dx > 0 ? "like" : "pass", dx); else setX(0); };
  const sign = (on: boolean, side: string, text: string, look: string) => <span aria-hidden="true" className={cx("absolute top-4 rounded-control px-4 py-2 text-title font-semibold shadow-float", side, look)} style={{ opacity: on ? Math.min(1, Math.abs(x) / FAR) : 0 }}>{text}</span>;
  return (
    <article onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { settle(); setX(0); }} onDragStart={(e) => e.preventDefault()}
      className={cx(face, "relative touch-pan-y select-none", !x && "transition-transform duration-200")} style={{ transform: x ? `translateX(${x}px) rotate(${x / 22}deg)` : undefined }}>
      <Face c={c} />
      {sign(x > 0, "left-4", "Like", "bg-leaf text-on-accent")}{sign(x < 0, "right-4", "Not this", "bg-surface text-ink")}
      <Link href={`/recipe/${c.id}`} prefetch={false} draggable={false} aria-label={`Open recipe: ${c.name}`} className="absolute inset-0 rounded-sheet" onClick={(e) => { if (dragged.current && e.detail) e.preventDefault(); }} />
    </article>
  );
}

const Round = ({ icon, label, onClick, look, filled = false, disabled = false, small = false }: { icon: IconName; label: string; onClick: () => void; look: string; filled?: boolean; disabled?: boolean; small?: boolean }) => (
  <button type="button" onClick={onClick} aria-disabled={disabled || undefined} className={cx("flex min-w-16 flex-col items-center gap-1 text-small font-semibold transition-transform duration-100 active:scale-95", disabled && "opacity-40")}>
    <span className={cx("flex items-center justify-center rounded-round", small ? "size-12" : "size-16", look)}><Icon name={icon} filled={filled} className={small ? "size-6" : "size-8"} /></span>{label}</button>
);

/** N3 */
export function Deck({ stamp, title, back, again, cards }: { stamp: string; title: string; back: string; again: string; cards: SwipeCard[] }) {
  const { run, say } = useMessages();
  const [start] = useState<Place>(() => (kept?.stamp === stamp ? kept : { stamp, now: { done: [], first: [], out: [] }, order: cards.map((c) => c.id), before: new Map(), line: Promise.resolve(), waiting: 0 }));
  const { order, before } = start, router = useRouter();
  const { done, first, out } = useSyncExternalStore(useCallback((draw: () => void) => { start.draw = draw; return () => { if (start.draw === draw) start.draw = undefined; }; }, [start]), () => start.now, () => start.now);
  const put = (change: (a: Answers) => Partial<Answers>) => { start.now = { ...start.now, ...change(start.now) }; start.draw?.(); };
  const setDone = (f: (xs: Done[]) => Done[]) => put((a) => ({ done: f(a.done) })), setFirst = (f: (xs: SwipeCard[]) => SwipeCard[]) => put((a) => ({ first: f(a.first) })), setOut = (f: (xs: string[]) => string[]) => put((a) => ({ out: f(a.out) }));
  const [gone, setGone] = useState<{ c: SwipeCard; to: number; n: number } | null>(null), [planning, setPlanning] = useState(false), count = useRef(0);
  // Leaving with likes still on their way: the page that comes next, such as the Cookbook, is loaded again once they are saved.
  useEffect(() => { kept = start; return () => { if (start.waiting) void start.line.then(() => { if (!start.draw) router.refresh(); }); }; }, [start, router]);
  const send = <T,>(call: () => Promise<Result<T>>) => { start.waiting++; const p = start.line.then(() => run(call, { quiet: true })).finally(() => { start.waiting--; }); start.line = p; return p; };
  // When the button that was used goes away, focus stays here instead of falling to the top of the page (QLT-05).
  const spot = useRef<HTMLDivElement & HTMLParagraphElement>(null), held = useRef(false);
  const hold = () => { held.current = document.activeElement !== document.body; };
  useEffect(() => { if (held.current && (!document.activeElement || document.activeElement === document.body)) spot.current?.focus({ preventScroll: true }); held.current = false; }, [done, first]);
  useEffect(() => { if (!gone) return; const t = setTimeout(() => setGone(null), 330); return () => clearTimeout(t); }, [gone]);

  const seen = new Set(done.map((x) => x.card.id)), at = (c: SwipeCard) => { const i = order.indexOf(c.id); return i < 0 ? order.length : i; };
  const fresh = cards.map((c) => (out.includes(c.id) ? { ...c, saved: false } : c)).sort((a, b) => at(a) - at(b)), left = fresh.filter((c) => !seen.has(c.id));
  const queue = [...first.filter((c) => !seen.has(c.id)).map((c) => left.find((y) => y.id === c.id) ?? c), ...left.filter((c) => !first.some((y) => y.id === c.id))];
  const now = queue[0], next = queue[1], last = done.at(-1), likes = done.filter((x) => x.choice === "like").length;

  const ahead = (c: SwipeCard) => setFirst((f) => [c, ...f.filter((y) => y.id !== c.id)]);
  const take = (id: string) => setDone((xs) => xs.filter((x) => x.card.id !== id));
  const decide = (choice: "like" | "pass", from = 0) => {
    if (!now) return;
    hold(); const c = now, to = choice === "like" ? 1 : -1;
    setDone((xs) => [...xs, { card: c, choice }]); setGone({ c, to: from || to, n: ++count.current });
    if (choice === "like") setOut((o) => o.filter((id) => id !== c.id));
    void send(() => swipeAction(c.id, choice)).then((r) => {
      // Something already in the Cookbook stays there, and undoing must not take it out.
      if (r.ok) before.set(c.id, choice === "like" ? { added: r.value === true } : { was: r.value });
      else { take(c.id); ahead(c); say(`${r.message} ${c.name} is back on top.`); }
    });
  };
  const undo = () => {
    if (!last) return;
    hold(); const was = last, { card: c, choice } = last;
    take(c.id); ahead(c); setGone(null);
    void send(async (): Promise<Result> => {
      const b = before.get(c.id);
      if (choice === "like") { if (!b?.added) return { ok: true, value: null }; setOut((o) => [...o, c.id]); return swipeAction(c.id, "undo_like"); }
      if (choice === "never") { const r = await swipeAction(c.id, "undo_never"); if (!r.ok) return r; }
      return swipeAction(c.id, "undo_pass", undefined, b?.was);
    }).then((r) => { if (!r.ok) { setOut((o) => o.filter((id) => id !== c.id)); setDone((xs) => (xs.some((x) => x.card.id === c.id) ? xs : [...xs, was])); say(r.message); } });
  };
  const because = (reason: (typeof REASONS)[number][0], said: string) => {
    if (!last) return;
    hold(); const { card: c } = last, never = reason === "never";
    setDone((xs) => xs.map((x) => (x === last ? { ...x, choice: never ? "never" : "pass", said } : x)));
    void send(() => (never ? swipeAction(c.id, "never") : swipeAction(c.id, "pass", reason))).then((r) => { if (!r.ok) { setDone((xs) => xs.map((x) => (x.card.id === c.id ? { card: c, choice: "pass" } : x))); say(r.message); } });
  };
  const similar = last && last.card.similar.flatMap((id) => left.find((c) => c.id === id) ?? []);
  const outcome = !last ? "" : last.choice === "like" ? `${last.card.name} is in your Cookbook. ` : last.said ? `${last.card.name}: ${last.said} ` : `Passed on ${last.card.name}. `;
  const chip = "inline-flex min-h-11 shrink-0 items-center rounded-round bg-tint px-4 font-semibold text-accent";
  const strip = (label: ReactNode, rest: ReactNode) => <div className="flex min-h-22 flex-col justify-center"><p ref={spot} tabIndex={-1} className="text-center text-small outline-none">{label}</p><div className="no-bar -mx-4 mt-1 flex gap-2 overflow-x-auto px-4 *:first:ml-auto *:last:mr-auto">{rest}</div></div>;
  return (
    <>
      <Top title={title} back={back}>{likes > 0 && <Link href="/cookbook" className="inline-flex min-h-11 items-center gap-1.5 px-3 font-semibold text-accent"><Icon name="heart" filled className="size-5" />{likes}<span className="sr-only"> liked. Open your Cookbook</span></Link>}</Top>
      <p role="status" className="sr-only">{outcome}{now ? `Showing ${now.name}. ${queue.length} left.` : "No more dishes."}</p>
      {now ? (
        <div className="mx-auto flex max-w-md flex-col pt-1 short:max-w-none">
          <div className="relative grid min-h-[calc(100dvh-var(--dock)-19.500rem)] short:min-h-80">
            {next && <div aria-hidden="true" inert className="absolute inset-0 translate-y-2.5 scale-[0.96] overflow-hidden rounded-sheet"><div className={cx(face, "h-full")}><Face c={next} /></div></div>}
            <Front key={now.id} c={now} decide={decide} />
            {gone && <div key={gone.n} aria-hidden="true" inert className="pointer-events-none absolute inset-0 z-1 animate-away motion-reduce:hidden" style={{ "--to": `${Math.sign(gone.to) * 130}%`, "--turn": `${Math.sign(gone.to) * 18}deg`, ...(Math.abs(gone.to) > 1 ? { transform: `translateX(${gone.to}px) rotate(${gone.to / 22}deg)` } : {}) } as CSSProperties}><div className={cx(face, "h-full")}><Face c={gone.c} /></div></div>}
          </div>
          <div role="group" aria-label="Your answer" className="mt-5 flex items-start justify-center gap-7">
            <Round icon="close" label="Not this" look="bg-soft text-ink border border-edge" onClick={() => decide("pass")} />
            <span className="pt-2"><Round small icon="undo" label="Undo" look="bg-tint text-accent" disabled={!last} onClick={undo} /></span>
            <Round icon="heart" filled label="Like" look="bg-accent text-on-accent" onClick={() => decide("like")} />
          </div>
          <div className="mt-2">
            {!last ? strip("Swipe right to like, left to pass. Tap a card for the recipe.", null)
              : last.choice === "like" ? strip(<><strong>{last.card.name}</strong> is in your Cookbook</>, <><Link href={`/recipe/${last.card.id}`} className={chip}>Make this</Link><button type="button" aria-haspopup="dialog" className={chip} onClick={() => setPlanning(true)}>Add to plan</button></>)
                : last.said ? strip(<><strong>{last.card.name}:</strong> {last.said}</>, null)
                  : strip(<>Why not {last.card.name}? (optional)</>, <>
                    {REASONS.slice(0, 1).map(([v, l, s]) => <button key={v} type="button" className={chip} onClick={() => because(v, s)}>{l}</button>)}
                    <button type="button" className={chip} onClick={() => { hold(); const like = similar?.[0]; if (like) ahead(like); setDone((xs) => xs.map((x) => (x === last ? { ...x, said: like ? "Here’s something like it." : "There’s nothing else like it here." } : x))); }}>Something similar</button>
                    {REASONS.slice(1).map(([v, l, s]) => <button key={v} type="button" className={chip} onClick={() => because(v, s)}>{l}</button>)}</>)}
          </div>
        </div>
      ) : (
        <div ref={spot} tabIndex={-1} className="outline-none"><Empty title="That’s everything for now" action={<><ButtonLink href={again} replace>Go through them again</ButtonLink><ButtonLink look="second" href="/now">Change my answers</ButtonLink>{likes > 0 && <ButtonLink look="second" icon="heart" href="/cookbook">See what I liked</ButtonLink>}{last && <Button look="quiet" icon="undo" onClick={undo}>Undo the last one</Button>}</>}>{likes ? `You liked ${likes} dish${likes === 1 ? "" : "es"}. They’re in your Cookbook.` : "You’ve been through every dish that fits your answers."}</Empty></div>
      )}
      <Sheet open={planning} onClose={() => setPlanning(false)} title={last ? `Plan ${last.card.name}` : ""}>{planning && last && <AddToPlan recipe={last.card} />}</Sheet>
      {now && <Seen kind="shown" recipes={[now.id]} />}
    </>
  );
}
