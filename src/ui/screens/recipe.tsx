"use client";
import { useState } from "react";
import { addMissingAction, cookedAction, neverRecommendAction, rateAction, undoCookedAction, usedUpAction } from "@/actions/food";
import type { RecipeView } from "@/server/views";
import { useMessages, useRun } from "@/ui/messages";
import { BackButton } from "@/ui/navigation";
import { Button, ButtonLink, Choice, Choices, FieldError, Notice, Photo, Row, Section, Tag } from "@/ui/parts";
import { AddToPlan, SaveButton } from "@/ui/recipes";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { Servings } from "@/ui/stepper";

type Line = RecipeView["ingredients"][number];
type Open = { kind: "plan" } | { kind: "swap"; line: Line } | { kind: "rate"; event?: string } | { kind: "used" };
const RATINGS = [["loved", "Loved it"], ["liked", "Liked it"], ["okay", "Okay"], ["not_liked", "Didn’t like it"]] as const;
const REASONS = [["too_spicy", "Too spicy"], ["too_bland", "Too bland"], ["too_long", "Too long"], ["too_difficult", "Too difficult"], ["unclear_steps", "Unclear steps"], ["other", "Other"]] as const;

/** R4 */
function Rate({ v, event, next }: { v: RecipeView; event?: string | undefined; next: (() => void) | undefined }) {
  const close = useCloseSheet(), { run, say } = useMessages(), [go, busy] = useRun();
  const [rating, setRating] = useState<string | null>(v.rating), [reason, setReason] = useState<string>(), [error, setError] = useState("");
  const finish = () => (next ? next() : close());
  return (
    <div className="space-y-6">
      {event && <p>Marked as cooked. <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={() => close(() => void run(() => undoCookedAction(event), { done: "Undone" }))}>Undo</button></p>}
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
/** R6. Nothing is removed unless it is ticked (FBK-02). */
function Used({ items }: { items: { id: string; name: string }[] }) {
  const close = useCloseSheet(), { say } = useMessages(), [go, busy] = useRun(), [gone, setGone] = useState<string[]>([]), [error, setError] = useState("");
  return (
    <div className="space-y-6">
      <Choices legend="Tick anything that’s finished" hint="We’ll take it out of your kitchen.">{items.map((i) => <Choice key={i.id} type="checkbox" checked={gone.includes(i.id)} onChange={() => setGone(gone.includes(i.id) ? gone.filter((g) => g !== i.id) : [...gone, i.id])}>{i.name}</Choice>)}</Choices>
      <FieldError>{error}</FieldError>
      <Button wide busy={busy} onClick={async () => { if (!gone.length) { close(); return; } const r = await go(() => usedUpAction(gone), { quiet: true }); if (r.ok) close(() => say("Kitchen updated")); else setError(r.message); }}>{gone.length ? "Update my kitchen" : "Nothing finished"}</Button>
    </div>
  );
}

const STATUS = { home: "At home", basic: "Basic", swap: "", missing: "Missing" };
/** R1 */
export function RecipeScreen({ v }: { v: RecipeView }) {
  const { run } = useMessages(), [go, busy] = useRun();
  const [n, setN] = useState(v.servings), [open, setOpen] = useState<Open | null>(null);
  // The list of what could be used up is fixed when cooking, before the kitchen changes.
  const at = n - 1;
  const missing = v.ingredients.filter((l) => l.status === "missing" && l.role === "essential" && !l.onList);
  const missingIds = [...new Set(missing.map((l) => l.id))];
  const shop = (ids: string[], text: string) => void go(() => addMissingAction(v.id, ids, n), { done: text });
  const cooked = async () => { const r = await go(() => cookedAction(v.id)); if (r.ok) setOpen({ kind: "rate", event: r.value }); };
  const title = open?.kind === "plan" ? `Plan ${v.name}` : open?.kind === "swap" ? `Instead of ${open.line.name.toLowerCase()}` : open?.kind === "used" ? "What did you use up?" : `Rate ${v.name}`;
  return (
    <>
      <div className="relative -mx-4"><Photo photo={v.photo} eager className="aspect-[4/3] w-full" />
        <div className="absolute inset-x-2 top-2 flex justify-between"><span className="rounded-round bg-surface"><BackButton fallback="/" /></span><span className="rounded-round bg-surface"><SaveButton id={v.id} name={v.name} saved={v.saved} /></span></div></div>
      <h1 className="mt-4 text-heading font-semibold">{v.name}</h1>
      <p className="text-muted">{v.region}{v.otherNames.length > 0 && ` · Also called ${v.otherNames.join(", ")}`}</p>
      <p className="mt-2">{v.description}</p>
      <p className="mt-3 flex flex-wrap gap-1">{v.allTags.map((t) => <Tag key={t}>{t}</Tag>)}{v.note && <Tag>{v.note}</Tag>}{v.neverRecommend && <Tag>Hidden by you</Tag>}</p>
      <div className="mt-4 space-y-3">
        {v.draft && <Notice><p><strong>Draft recipe.</strong> Nobody has cooked it from these steps yet, and its allergens haven’t been checked by a second person. Please don’t rely on it.</p></Notice>}
        {v.allergyNotice && <Notice icon="shield"><p>{v.allergyNotice}</p></Notice>}
        {v.safetyNotes.map((s) => <Notice key={s}><p>{s}</p></Notice>)}
      </div>
      <dl className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-3 rounded-card bg-soft p-4">
        {([["Prep", v.prep], ["Cook", v.cook], ...(v.waiting ? [["Soak or rest", v.waiting]] : []), ["Total", v.total], ["Difficulty", v.difficulty], ["Spice", v.spice]] as [string, string][]).map(([k, t]) => <div key={k}><dt className="text-small text-muted">{k}</dt><dd className="font-semibold">{t}</dd></div>)}
      </dl>

      <Section title="Ingredients">
        <Servings value={n} onChange={setN} />
        {n >= v.baseServings * 2 && <p className="mt-2 text-small">Larger batches may need a bigger pan and more time.</p>}
        <ul className="mt-3">{v.ingredients.map((l, i) => (
          <Row key={i} className="flex-wrap items-start! py-3!">
            <div className="min-w-1/2 flex-1">
              <p><strong>{l.amounts[at]}</strong> {l.name}{l.preparation && `, ${l.preparation}`}</p>
              <p className="text-small text-muted">{[l.role !== "essential" && (l.role === "garnish" ? "Garnish" : "Optional"), l.status === "swap" ? `You have ${l.swap}, which also works` : l.status === "missing" && l.role !== "essential" ? "Not in your kitchen" : STATUS[l.status], l.needMore[at] && "You may need more"].filter(Boolean).join(" · ")}</p>
              {l.substitutes.length > 0 && <button type="button" aria-haspopup="dialog" className="min-h-11 text-small underline underline-offset-4" onClick={() => setOpen({ kind: "swap", line: l })}>What else works?<span className="sr-only"> For {l.name}</span></button>}
            </div>
            {l.status === "missing" && (l.onList ? <span className="py-2 text-small">On your list</span> : <Button look="second" aria-label={`Add ${l.name} to shopping list`} busy={busy} onClick={() => shop([l.id], `${l.name} added to this week’s list`)}>Add</Button>)}
          </Row>))}</ul>
        {missingIds.length > 1 && <Button look="second" wide icon="list" className="mt-3" busy={busy} onClick={() => shop(missingIds, `${missingIds.length} ingredients added to this week’s list`)}>Add all {missingIds.length} missing to shopping list</Button>}
      </Section>

      <Section title="Equipment"><ul className="list-disc space-y-1 pl-5">{v.equipment.map((e) => <li key={e.name}>{e.name}{e.alternative && <span className="block text-muted">Without it: {e.alternative}</span>}</li>)}{v.utensils.map((u) => <li key={u}>{u}</li>)}</ul></Section>
      <Section title="Method" action={<ButtonLink look="quiet" prefetch={false} href={`/recipe/${v.id}/cook?serves=${n}`}>Cook step by step</ButtonLink>}><ol className="space-y-4">{v.method.map((s, i) => <li key={i} className="flex gap-3"><span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-round bg-accent font-semibold text-on-accent">{i + 1}</span><p className="pt-0.5">{s}</p></li>)}</ol></Section>
      {([["Tips", v.tips], ["Storage", [v.storage]], ["Variations", v.variations], ["Serve with", v.serveWith]] as [string, string[]][]).filter(([, xs]) => xs.length).map(([t, xs]) => <Section key={t} title={t}><ul className="list-disc space-y-1 pl-5">{xs.map((s) => <li key={s}>{s}</li>)}</ul></Section>)}
      {v.videos.length > 0 && <Section title="Videos"><ul className="space-y-2">{v.videos.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noreferrer" className="block rounded-card border border-line p-3"><span className="font-semibold underline underline-offset-4">{x.title}</span><span className="block text-small text-muted">External video on YouTube · {x.channel} · {x.language}</span>{x.note && <span className="block text-small">{x.note}</span>}</a></li>)}</ul></Section>}
      <Section title="Nutrition per serving (estimate)">
        <dl className="divide-y divide-line">{([["Calories", `${v.nutrition.values.calories} kcal`], ["Protein", `${v.nutrition.values.protein} g`], ["Carbohydrate", `${v.nutrition.values.carbohydrate} g`], ["Fat", `${v.nutrition.values.fat} g`], ["Fibre", `${v.nutrition.values.fibre} g`]] as const).map(([k, t]) => <div key={k} className="flex flex-wrap justify-between py-2"><dt>{k}</dt><dd>{t}</dd></div>)}</dl>
        <p className="mt-2 text-small text-muted">{!v.nutrition.reliable && `Incomplete: some figures are missing for ${v.nutrition.notCounted.join(", ")}. `}Optional ingredients and garnishes are not counted.</p>
      </Section>
      <Section title="Your view">
        <Button look="second" wide aria-haspopup="dialog" onClick={() => setOpen({ kind: "rate" })}>{v.rating ? `You said: ${RATINGS.find(([k]) => k === v.rating)![1]}` : "Rate this recipe"}</Button>
        <Button look="quiet" wide className="mt-2" busy={busy} onClick={() => void go(() => neverRecommendAction(v.id, !v.neverRecommend), v.neverRecommend ? { done: "This recipe can be suggested again" } : { done: "This recipe won’t be suggested again", undo: () => run(() => neverRecommendAction(v.id, false)) })}>{v.neverRecommend ? "Suggest this again" : "Never recommend this"}</Button>
      </Section>

      <div className="sticky bottom-(--dock) z-5 -mx-4 mt-8 flex flex-wrap gap-2 border-t border-line bg-surface px-4 py-3">
        <Button look="second" className="flex-1" aria-haspopup="dialog" onClick={() => setOpen({ kind: "plan" })}>Add to plan</Button>
        <Button className="flex-1" busy={busy} onClick={() => void cooked()}>I cooked this</Button>
      </div>

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={title}>
        {open?.kind === "plan" && <AddToPlan recipe={v} servings={n} />}
        {open?.kind === "swap" && <ul className="space-y-4">{open.line.substitutes.map((s) => <li key={s.name}><p><strong>{s.amounts[at]}</strong> {s.name}</p><p className="text-muted">{s.effect}</p></li>)}</ul>}
        {open?.kind === "rate" && <Rate v={v} event={open.event} next={open.event && v.couldUseUp.length ? () => setOpen({ kind: "used" }) : undefined} />}
        {open?.kind === "used" && <Used items={v.couldUseUp} />}
      </Sheet>
    </>
  );
}
