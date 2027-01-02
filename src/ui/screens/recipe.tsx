"use client";
import Link from "next/link";
import { useState } from "react";
import { addMissingAction, cookedAction, neverRecommendAction, noteOnRecipeAction, rateAction, undoCookedAction, undoUsedAction, usedAction } from "@/actions/food";
import type { UsedView } from "@/domain/using";
import type { RecipeView } from "@/server/views";
import { useMessages, useRun } from "@/ui/messages";
import { BackButton } from "@/ui/navigation";
import { Icon } from "@/ui/icons";
import { Button, ButtonLink, Choice, Choices, DietTag, Field, FieldError, input, Notice, Photo, Row, Section, Tag, textLink } from "@/ui/parts";
import { AddToPlan, CardStrip, MoreButton, SaveButton } from "@/ui/recipes";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { Servings } from "@/ui/stepper";

type Line = RecipeView["ingredients"][number];
type Open = { kind: "plan" } | { kind: "swap"; line: Line } | { kind: "rate"; event?: string; used?: UsedView } | { kind: "used"; used: UsedView } | { kind: "note" };
const RATINGS = [["loved", "Loved it"], ["liked", "Liked it"], ["okay", "Okay"], ["not_liked", "Didn’t like it"]] as const;
const REASONS = [["too_spicy", "Too spicy"], ["too_bland", "Too bland"], ["too_long", "Too long"], ["too_difficult", "Too difficult"], ["unclear_steps", "Unclear steps"], ["other", "Other"]] as const;

/** R4. `after` runs once the sheet is closed. */
export function Rate({ v, event, next }: { v: Pick<RecipeView, "id" | "rating">; event?: string | undefined; next: (() => void) | undefined }) {
  const close = useCloseSheet(), { run, say } = useMessages(), [go, busy] = useRun();
  const [rating, setRating] = useState<string | null>(v.rating), [reason, setReason] = useState<string>(), [error, setError] = useState("");
  const finish = () => (next ? next() : close());
  return (
    <div className="space-y-6">
      {event && <p>Marked as cooked. <button type="button" className="min-h-11 font-semibold text-accent underline underline-offset-4" onClick={() => close(() => void run(() => undoCookedAction(event), { done: "Undone" }))}>Undo</button></p>}
      <Choices legend="How was it?">{RATINGS.map(([k, l]) => <Choice key={k} type="radio" name="rating" checked={rating === k} onChange={() => setRating(k)}>{l}</Choice>)}</Choices>
      {rating && <Choices legend="Anything to tell us? (optional)">{REASONS.map(([k, l]) => <Choice key={k} type="checkbox" checked={reason === k} onChange={() => setReason(reason === k ? undefined : k)}>{l}</Choice>)}</Choices>}
      <FieldError>{error}</FieldError>
      <div className="space-y-2">
        <Button wide busy={busy} onClick={async () => { if (!rating) { setError("Choose a rating, or skip."); return; } const r = await go(() => rateAction(v.id, rating, reason), { quiet: true }); if (!r.ok) setError(r.message); else if (next) next(); else close(() => say("Rating saved")); }}>Save rating</Button>
        {event ? <Button wide look="quiet" onClick={finish}>Skip</Button> : v.rating && <Button wide look="quiet" busy={busy} onClick={async () => { const r = await go(() => rateAction(v.id, null), { quiet: true }); if (r.ok) close(() => say("Rating removed")); else setError(r.message); }}>Remove my rating</Button>}
      </div>
    </div>
  );
}
export const hasUses = (u: UsedView) => u.amounts.length + u.finished.length > 0;
/** R6. Amounts that can be worked out are offered ready ticked. Nothing changes until the button is tapped (KIT-16, FBK-02). `event` is for a dish marked as cooked from the plan. */
export function Used({ of, event }: { of: UsedView; event?: string }) {
  const close = useCloseSheet(), { run, say } = useMessages(), [go, busy] = useRun(), [error, setError] = useState("");
  const [less, setLess] = useState(() => of.amounts.filter((a) => a.sure).map((a) => a.id)), [gone, setGone] = useState<string[]>([]);
  const flip = (xs: string[], id: string) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]);
  const save = async () => {
    if (!less.length && !gone.length) { close(); return; }
    const r = await go(() => usedAction({ recipe: of.recipe, servings: of.servings, finished: gone, amounts: of.amounts.filter((a) => less.includes(a.id)).map((a) => ({ ingredient: a.id, quantity: a.quantity, unit: a.unit })) }), { quiet: true });
    if (r.ok) close(() => say({ text: "Kitchen updated", action: { label: "Undo", run: () => void run(() => undoUsedAction(r.value), { done: "Undone" }) } })); else setError(r.message);
  };
  return (
    <div className="space-y-6">
      {event && <p>Marked as cooked. <button type="button" className="min-h-11 font-semibold text-accent underline underline-offset-4" onClick={() => close(() => void run(() => undoCookedAction(event), { done: "Undone" }))}>Undo</button></p>}
      {of.amounts.length > 0 && <Choices legend="Take off what you used" hint={`Worked out from the recipe for ${of.servings}. Untick anything that’s wrong.`} stacked>{of.amounts.map((a) => <Choice key={a.id} type="checkbox" card hint={a.text} checked={less.includes(a.id)} onChange={() => setLess(flip(less, a.id))}>{a.name}</Choice>)}</Choices>}
      {of.finished.length > 0 && <Choices legend="Tick anything that’s finished" hint="We’ll take it out of your kitchen.">{of.finished.map((i) => <Choice key={i.id} type="checkbox" checked={gone.includes(i.id)} onChange={() => setGone(flip(gone, i.id))}>{i.name}</Choice>)}</Choices>}
      <FieldError>{error}</FieldError>
      <Button wide busy={busy} onClick={() => void save()}>{less.length || gone.length ? "Update my kitchen" : "Leave my kitchen as it is"}</Button>
    </div>
  );
}
/** RCP-12 */
function NoteForm({ v }: { v: Pick<RecipeView, "id" | "myNote"> }) {
  const close = useCloseSheet(), { run, say } = useMessages(), [go, busy] = useRun(), [text, setText] = useState(v.myNote), [error, setError] = useState("");
  const save = async (to: string) => {
    const r = await go(() => noteOnRecipeAction(v.id, to), { quiet: true });
    if (!r.ok) { setError(r.message); return; }
    close(() => say(to.trim() || !v.myNote ? "Note saved" : { text: "Note deleted", action: { label: "Undo", run: () => void run(() => noteOnRecipeAction(v.id, r.value), { done: "Undone" }) } }));
  };
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!text.trim() && !v.myNote) { setError("Write a note first."); return; } void save(text); }}>
      <Field label="Your note" hint="You’ll see it here and while you cook. Other testers can’t see it."><textarea className={input} rows={5} maxLength={1000} value={text} placeholder="For example, used less salt" onChange={(e) => { setText(e.target.value); setError(""); }} /></Field>
      <FieldError>{error}</FieldError>
      <Button type="submit" wide busy={busy}>Save note</Button>
      {v.myNote && <Button look="quiet" wide busy={busy} onClick={() => void save("")}>Delete note</Button>}
    </form>
  );
}

const STATUS = { home: "At home", basic: "Basic", swap: "", missing: "Missing" };
const HEAT: Record<string, number> = { Mild: 1, Medium: 2, Hot: 3 };
/** Servings chosen for a recipe, kept while the app is open, so that they survive a look at the steps or another page. */
const kept = new Map<string, { n: number; usual: number }>();
/** R1 */
export function RecipeScreen({ v }: { v: RecipeView }) {
  const { run } = useMessages(), [go, busy] = useRun();
  const [n, setServings] = useState(() => { const k = kept.get(v.id); return k?.usual === v.servings ? k.n : v.servings; }), [open, setOpen] = useState<Open | null>(null);
  const setN = (to: number) => { kept.set(v.id, { n: to, usual: v.servings }); setServings(to); };
  const at = n - 1;
  const missing = v.ingredients.filter((l) => l.status === "missing" && l.role === "essential" && !l.onList);
  const missingIds = [...new Set(missing.map((l) => l.id))];
  const shop = (ids: string[], text: string) => void go(() => addMissingAction(v.id, ids, n), { done: text });
  const cooked = async () => { const r = await go(() => cookedAction(v.id, n)); if (r.ok) setOpen({ kind: "rate", ...r.value }); };
  const title = open?.kind === "plan" ? `Plan ${v.name}` : open?.kind === "swap" ? `Instead of ${open.line.name.toLowerCase()}` : open?.kind === "used" ? "What did you use?" : open?.kind === "note" ? `Note on ${v.name}` : `Rate ${v.name}`;
  return (
    <>
      <div className="relative -mx-4"><Photo of={v} eager className="aspect-[10/9] w-full lg:aspect-[2/1]" />
        <div className="absolute inset-x-3 top-3 flex justify-between"><span className="rounded-round bg-surface shadow-float"><BackButton fallback="/" /></span><span className="flex gap-2 text-accent"><SaveButton id={v.id} name={v.name} saved={v.saved} className="bg-surface shadow-float" /><MoreButton card={v} className="bg-surface shadow-float" /></span></div></div>
      <div className="relative -mx-4 -mt-7 rounded-t-sheet bg-surface px-4 pt-6">
        <p className="font-semibold text-accent">{v.region}</p>
        <h1 className="mt-1 text-display font-semibold">{v.name}</h1>
        {v.otherNames.length > 0 && <p className="mt-1.5 text-muted">Also called {v.otherNames.join(", ")}</p>}
        <p className="mt-3">{v.description}</p>
        <p className="mt-3 flex flex-wrap items-center gap-2">{v.allTags.map((t, i) => (i ? <Tag key={t}>{t}</Tag> : <DietTag key={t}>{t}</DietTag>))}{v.note && <Tag tone="haldi">{v.note}</Tag>}{v.neverRecommend && <Tag tone="haldi">Hidden by you</Tag>}</p>
      </div>
      <div className="mt-4 space-y-3">
        {v.draft && <Notice><p><strong>Draft recipe.</strong> Nobody has cooked it from these steps yet, and its allergens haven’t been checked by a second person. Please don’t rely on it.</p></Notice>}
        {v.allergyNotice && <Notice icon="shield"><p>{v.allergyNotice}</p></Notice>}
        {v.safetyNotes.map((s) => <Notice key={s}><p>{s}</p></Notice>)}
        {v.myNote && <Notice icon="cookbook"><p className="font-semibold">Your note</p><p className="wrap-anywhere whitespace-pre-line">{v.myNote}</p><button type="button" aria-haspopup="dialog" className={textLink} onClick={() => setOpen({ kind: "note" })}>Change note</button></Notice>}
      </div>
      <dl className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-x-3 gap-y-4 border-y border-line py-5">
        {([["Prep", v.prep], ["Cook", v.cook], ...(v.waiting ? [["Waiting", v.waiting]] : []), ["Total", v.total], ["Difficulty", v.difficulty], ["Spice", v.spice]] as [string, string][]).map(([k, t]) => <div key={k}><dt className="text-small text-muted">{k}</dt><dd className="font-semibold">{t}{k === "Spice" && HEAT[t] && <span aria-hidden="true" className="ml-1 inline-flex align-middle text-danger">{Array.from({ length: HEAT[t] }, (_, i) => <Icon key={i} name="chilli" filled className="-mr-1 size-4" />)}</span>}</dd></div>)}
      </dl>

      {v.waits.length > 0 && <div className="mt-4">{v.ahead
        ? <Notice icon="clock"><p className="font-semibold">Start this ahead</p><ul className="space-y-1">{v.waits.map((w) => <li key={w}>{w}.</li>)}</ul></Notice>
        : <p className="text-small text-muted">The waiting: {v.waits.map((w, i) => (i ? w[0]!.toLowerCase() + w.slice(1) : w)).join(", then ")}.</p>}</div>}

      <Section title="Ingredients">
        <div className="rounded-card bg-soft py-2 pr-2 pl-4"><Servings value={n} onChange={setN} /></div>
        {n >= v.baseServings * 2 && <p className="mt-2 text-small">Larger batches may need a bigger pan and more time.</p>}
        <ul className="mt-3">{v.ingredients.map((l, i) => (
          <Row key={i} className="flex-wrap items-start! py-3!">
            <div className="min-w-1/2 flex-1">
              <p><strong>{l.amounts[at]}</strong> {l.name}{l.preparation && `, ${l.preparation}`}</p>
              <p className="flex items-start gap-1 text-small text-muted">{(l.status === "home" || l.status === "swap") && <Icon name="check" className="mt-0.5 size-4 text-leaf" />}{[l.role !== "essential" && (l.role === "garnish" ? "Garnish" : "Optional"), l.status === "swap" ? `You have ${l.swap}, which also works` : l.status === "missing" && l.role !== "essential" ? "not in your kitchen" : STATUS[l.status], l.needMore[at] && "you may need more"].filter(Boolean).join(", ")}</p>
              {l.substitutes.length > 0 && <button type="button" aria-haspopup="dialog" className="min-h-11 text-small font-semibold text-accent underline underline-offset-4" onClick={() => setOpen({ kind: "swap", line: l })}>What else works?<span className="sr-only"> For {l.name}</span></button>}
            </div>
            {l.status === "missing" && (l.onList ? <span className="py-2"><Tag tone="leaf">On your list</Tag></span> : <Button look="second" aria-label={`Add ${l.name} to shopping list`} busy={busy} onClick={() => shop([l.id], `${l.name} added to this week’s list`)}>Add</Button>)}
          </Row>))}</ul>
        {missingIds.length > 1 && <Button look="second" wide icon="list" className="mt-3" busy={busy} onClick={() => shop(missingIds, `${missingIds.length} ingredients added to this week’s list`)}>Add all {missingIds.length} missing to shopping list</Button>}
      </Section>

      <Section title="Equipment"><ul className="list-disc space-y-1 pl-5 marker:text-accent">{v.equipment.map((e) => <li key={e.name}>{e.name}{e.alternative && <span className="block text-muted">Without it: {e.alternative}</span>}</li>)}{v.utensils.map((u) => <li key={u}>{u}</li>)}</ul></Section>
      <Section title="Method"><ButtonLink look="haldi" wide prefetch={false} href={`/recipe/${v.id}/cook?serves=${n}`}>Cook step by step</ButtonLink><ol className="mt-5 space-y-5">{v.method.map((s, i) => <li key={i} className="flex gap-3"><span aria-hidden="true" className="w-8 shrink-0 text-heading font-semibold text-accent">{i + 1}</span><p className="min-w-0 flex-1 pt-1">{s}</p></li>)}</ol></Section>
      {v.pairs.length > 0 && <Section title="Complete your meal">
        <CardStrip cards={v.pairs} />
        {v.serveWith.length > 0 && <p className="mt-3 text-muted">Also good with it: {v.serveWith.map((s) => s[0]!.toLowerCase() + s.slice(1)).join(", ")}.</p>}
        <Button look="second" wide icon="plan" className="mt-3" aria-haspopup="dialog" onClick={() => setOpen({ kind: "plan" })}>Plan a whole meal</Button></Section>}
      {v.twice.length > 0 && <Section title="Cook once, eat twice"><ul>{v.twice.map((t) => (
        <li key={t.id} className="border-b border-line last:border-0"><Link href={`/recipe/${t.id}`} prefetch={false} className="flex items-start gap-3 py-3"><Photo of={t.picture} zoom width="3.5rem" className="size-14 rounded-round" /><span className="min-w-0 flex-1"><span className="block font-semibold">{t.name}</span><span className="block text-small">{t.why}</span></span></Link></li>))}</ul></Section>}
      {([["Tips", v.tips], ["Storage", [v.storage]], ["Variations", v.variations], ["How to serve", v.pairs.length ? [] : v.serveWith]] as [string, string[]][]).filter(([, xs]) => xs.length).map(([t, xs]) => <Section key={t} title={t}><ul className="list-disc space-y-1.5 pl-5 marker:text-accent">{xs.map((s) => <li key={s}>{s}</li>)}</ul></Section>)}
      {v.videos.length > 0 && <Section title="Videos"><ul className="space-y-2">{v.videos.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noreferrer" className="block rounded-card bg-soft p-4"><span className="font-semibold underline underline-offset-4">{x.title}</span><span className="block text-small text-muted">External video on YouTube · {x.channel} · {x.language}</span>{x.note && <span className="block text-small">{x.note}</span>}</a></li>)}</ul></Section>}
      <Section title="Nutrition per serving (estimate)">
        <dl className="divide-y divide-line">{([["Calories", `${v.nutrition.values.calories} kcal`], ["Protein", `${v.nutrition.values.protein} g`], ["Carbohydrate", `${v.nutrition.values.carbohydrate} g`], ["Fat", `${v.nutrition.values.fat} g`], ["Fibre", `${v.nutrition.values.fibre} g`]] as const).map(([k, t]) => <div key={k} className="flex flex-wrap justify-between py-2"><dt>{k}</dt><dd className="font-semibold">{t}</dd></div>)}</dl>
        <p className="mt-2 text-small text-muted">{!v.nutrition.reliable && `Incomplete: some figures are missing for ${v.nutrition.notCounted.join(", ")}. `}Optional ingredients and garnishes are not counted.</p>
      </Section>
      <Section title="Your view">
        <Button look="second" wide aria-haspopup="dialog" onClick={() => setOpen({ kind: "rate" })}>{v.rating ? `You said: ${RATINGS.find(([k]) => k === v.rating)![1]}` : "Rate this recipe"}</Button>
        {!v.myNote && <Button look="second" wide className="mt-2" aria-haspopup="dialog" onClick={() => setOpen({ kind: "note" })}>Add a note</Button>}
        <Button look="quiet" wide className="mt-2" busy={busy} onClick={() => void go(() => neverRecommendAction(v.id, !v.neverRecommend), v.neverRecommend ? { done: "This recipe can be suggested again" } : { done: "This recipe won’t be suggested again", undo: () => run(() => neverRecommendAction(v.id, false)) })}>{v.neverRecommend ? "Suggest this again" : "Never recommend this"}</Button>
      </Section>

      <div className="sticky bottom-(--dock) z-5 -mx-4 mt-8 flex flex-wrap gap-2 border-t border-line bg-surface px-4 py-3">
        <Button look="second" className="flex-1" aria-haspopup="dialog" onClick={() => setOpen({ kind: "plan" })}>Add to plan</Button>
        <Button className="flex-1" busy={busy} onClick={() => void cooked()}>I cooked this</Button>
      </div>

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={title}>
        {open?.kind === "plan" && <AddToPlan recipe={v} servings={n} />}
        {open?.kind === "swap" && <ul className="space-y-4">{open.line.substitutes.map((s) => <li key={s.name}><p><strong>{s.amounts[at]}</strong> {s.name}</p><p className="text-muted">{s.effect}</p></li>)}</ul>}
        {open?.kind === "rate" && <Rate v={v} event={open.event} next={open.used && hasUses(open.used) ? () => setOpen({ kind: "used", used: open.used! }) : undefined} />}
        {open?.kind === "used" && <Used of={open.used} />}
        {open?.kind === "note" && <NoteForm v={v} />}
      </Sheet>
    </>
  );
}
