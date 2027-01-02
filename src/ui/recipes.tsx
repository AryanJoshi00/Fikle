"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useOptimistic, useState, type ReactNode } from "react";
import type { Card as CardData } from "@/server/views";
import { neverRecommendAction, notNowAction, planDishAction, restoreSavedAction, saveRecipeAction, undoNotNowAction, undoPlannedAction, unsaveRecipeAction } from "@/actions/food";
import { Icon } from "./icons";
import { useMessages } from "./messages";
import { useAppInfo } from "./navigation";
import { Button, Choice, Choices, cx, DietTag, Field, FieldError, IconButton, input, MenuRow, Photo, Reason, Tag } from "./parts";
import { Sheet, useCloseSheet } from "./sheet";
import { Servings } from "./stepper";

function useSave(id: string, name: string, saved: boolean) {
  const { run } = useMessages();
  // Shows the change at once. If saving fails it goes back by itself and a message explains why (QLT-10).
  const [shown, show] = useOptimistic(saved);
  const toggle = () => startTransition(async () => {
    show(!shown);
    if (shown) await run(() => unsaveRecipeAction(id), { done: `${name} removed from Cookbook`, undo: (at) => (at ? restoreSavedAction(id, at) : saveRecipeAction(id)) });
    else await run(() => saveRecipeAction(id), { done: "Saved to Cookbook" });
  });
  return [shown, toggle] as const;
}
export function SaveButton({ id, name, saved, className }: { id: string; name: string; saved: boolean; className?: string }) {
  const [on, toggle] = useSave(id, name, saved);
  return <IconButton icon="book" filled={on} aria-pressed={on} label={`Save ${name}`} onClick={toggle} {...(className ? { className } : {})} />;
}

/** Day, meal and servings. Used to add a dish (R5) and to move one (P3). */
export function PlanForm({ start, button, onSubmit, servings, others = [] }: {
  start: { date: string; meal: string }; button: string; servings?: number; onSubmit: (date: string, meal: string, servings: number, also: string[]) => Promise<string | undefined>;
  /** Dishes that can be added to the same meal (RCP-13). */ others?: CardData["goesWith"];
}) {
  const { days, meals } = useAppInfo();
  const [date, setDate] = useState(days.some((d) => d.date === start.date) ? start.date : days[0]!.date);
  const [meal, setMeal] = useState(start.meal), [n, setN] = useState(servings ?? 2);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [also, setAlso] = useState<string[]>([]);
  const offered = meals.some((m) => m.value === meal) ? meals : [...meals, { value: meal, label: meal[0]!.toUpperCase() + meal.slice(1) }];
  return (
    <div className="space-y-5">
      <Field label="Day"><select className={input} value={date} onChange={(e) => setDate(e.target.value)}>{days.map((d) => <option key={d.date} value={d.date}>{d.label}</option>)}</select></Field>
      <Choices legend="Meal">{offered.map((m) => <Choice key={m.value} type="radio" name="meal" checked={meal === m.value} onChange={() => setMeal(m.value)}>{m.label}</Choice>)}</Choices>
      {servings !== undefined && <Servings value={n} onChange={setN} />}
      {others.length > 0 && <Choices legend="Add something with it? (optional)" hint="These go well together. They’re planned for the same meal and servings.">{others.map((o) => <Choice key={o.id} type="checkbox" checked={also.includes(o.id)} onChange={() => setAlso(also.includes(o.id) ? also.filter((x) => x !== o.id) : [...also, o.id])}>{o.name}</Choice>)}</Choices>}
      <FieldError>{error}</FieldError>
      <Button wide busy={busy} onClick={async () => { setBusy(true); setError(""); setError(await onSubmit(date, meal, n, also) ?? ""); setBusy(false); }}>{button}</Button>
    </div>
  );
}
export function AddToPlan({ recipe, servings }: { recipe: Pick<CardData, "id" | "planMeal" | "goesWith">; servings?: number }) {
  const info = useAppInfo(), { run, say } = useMessages(), close = useCloseSheet();
  return (
    <PlanForm start={{ date: info.today, meal: recipe.planMeal }} servings={servings ?? info.servings} others={recipe.goesWith} button="Add to plan" onSubmit={async (date, meal, n, also) => {
      const r = await run(() => planDishAction(date, meal, recipe.id, n, also), { quiet: true });
      if (!r.ok) return r.message;
      const text = `${also.length ? `${also.length + 1} dishes added` : "Added"} to ${meal}, ${info.days.find((d) => d.date === date)?.label ?? date}`;
      close(() => say({ text, action: { label: "Undo", run: () => void run(() => undoPlannedAction(r.value), { done: "Undone" }) } }));
      return undefined;
    }} />
  );
}

/** H2: what can be done with a suggested recipe. Every answer is one tap, and each means something different (FBK-06). */
function Menu({ card, step, setStep }: { card: CardData; step: Step; setStep: (s: Step) => void }) {
  const { run } = useMessages(), close = useCloseSheet(), router = useRouter();
  const [on, toggle] = useSave(card.id, card.name, card.saved);
  if (step === "plan") return <AddToPlan recipe={card} />;
  const rest = (reason: string, done: string) => close(() => void run(() => notNowAction(card.id, reason), { done, undo: (was) => undoNotNowAction(card.id, was) }));
  return (
    <div>
      <MenuRow icon="book" filled={on} onClick={() => close(toggle)}>{on ? "Remove from Cookbook" : "Save for later"}</MenuRow>
      <MenuRow icon="plan" onClick={() => setStep("plan")}>Add to plan</MenuRow>
      <MenuRow icon="shuffle" role="link" onClick={() => close(() => router.push(`/recipe/${card.id}/similar`))}>Show something similar</MenuRow>
      <h3 className="mt-5 mb-1 font-semibold">Not for you right now?</h3>
      <MenuRow icon="clock" hint="We’ll leave it out until tomorrow" onClick={() => rest("not_in_the_mood", `${card.name} will be back tomorrow`)}>Not in the mood</MenuRow>
      <MenuRow icon="check" hint="We’ll leave it out for 7 days" onClick={() => rest("already_made", `${card.name} will be back in 7 days`)}>Already made this</MenuRow>
      <MenuRow icon="alert" hint="We’ll suggest simpler dishes" onClick={() => rest("too_difficult", "Got it. We’ll suggest simpler dishes")}>Too complicated</MenuRow>
      <MenuRow icon="hide" hint="We won’t suggest it again. You can undo this in your profile" onClick={() => close(() => void run(() => neverRecommendAction(card.id, true), { done: `${card.name} won’t be suggested again`, undo: () => neverRecommendAction(card.id, false) }))}>Don’t like this dish</MenuRow>
    </div>
  );
}
type Step = "menu" | "plan";
export function MoreButton({ card, className }: { card: CardData; className?: string }) {
  const [step, setStep] = useState<Step | null>(null);
  return (
    <>
      <IconButton icon="more" label={`More for ${card.name}`} aria-haspopup="dialog" onClick={() => setStep("menu")} {...(className ? { className } : {})} />
      <Sheet open={step !== null} onClose={() => setStep(null)} title={step === "plan" ? `Plan ${card.name}` : card.name}>{step && <Menu card={card} step={step} setStep={setStep} />}</Sheet>
    </>
  );
}

/** THE recipe card (HOM-07). `lead` is the large one on Home, `tile` stands in a sideways row, `row` is the compact one in lists. */
export function RecipeCard({ card, look = "row", children }: { card: CardData; look?: "lead" | "tile" | "row"; children?: ReactNode }) {
  const row = look === "row", lead = look === "lead";
  const save = <SaveButton id={card.id} name={card.name} saved={card.saved} {...(row ? {} : { className: "bg-surface text-accent shadow-float" })} />, more = <MoreButton card={card} />;
  return (
    <article className="relative">
      <div className={cx(row && "flex gap-3")}>
        <div className={cx("relative", row ? "w-(--thumb) shrink-0" : "w-full")}>
          <Photo of={card} eager={lead} zoom={row} {...(lead ? {} : { width: row ? "6rem" : "12rem" })} className={cx("w-full rounded-card", lead ? "aspect-[6/5] lg:aspect-[2/1]" : "aspect-square", lead && "animate-serve")} />
          {!row && <div className="absolute top-2 right-2 z-1">{save}</div>}
          {!row && card.draft && <span className="absolute bottom-2 left-2"><Draft /></span>}
        </div>
        <div className={cx("min-w-0 flex-1", !row && "mt-2.5")}>
          <div className="flex flex-wrap items-start justify-end gap-x-1">
            <h3 className={cx("min-w-1/2 flex-1 font-semibold", lead ? "text-heading" : "leading-snug")}>
              {/* The whole card opens the recipe. The buttons sit above this link. */}
              <Link href={`/recipe/${card.id}`} prefetch={false} className="after:absolute after:inset-0">{card.name}</Link>
            </h3>
            <div className="relative z-1 -mt-2 -mr-2 -mb-3 flex text-accent">{row && save}{more}</div>
          </div>
          <p className={cx("flex flex-wrap gap-x-3 text-small text-muted", row ? "pr-1" : "mt-1")}><span>{card.time}</span>{" "}<span>{card.cuisine}</span></p>
          {card.ahead && <p className="mt-1.5"><Ahead>{card.ahead}</Ahead></p>}
          {card.reason && <p className="mt-1.5"><Reason>{card.reason}</Reason></p>}
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">{card.tags.map((t, i) => (i ? <span key={t} className="text-small">{t}</span> : <DietTag key={t}>{t}</DietTag>))}{row && card.draft && <Tag>Draft</Tag>}{card.note && <Tag tone="haldi">{card.note}</Tag>}</p>
        </div>
      </div>
      {children && <div className="relative z-1 mt-3">{children}</div>}
    </article>
  );
}
/** Said on every card that can't be cooked right away (RCP-14). */
export const Ahead = ({ children }: { children: string }) => <span className="inline-flex items-center gap-1 text-small font-semibold"><Icon name="clock" className="size-4" />{children}</span>;
export const Draft = () => <span className="rounded-small bg-surface px-2 py-0.5 text-small">Draft</span>;
export const cardRow = "border-b border-line pb-5 last:border-0 lg:last:border-b";
/** One recipe after another on a phone, two beside each other on a computer. */
export const cardGrid = "grid grid-cols-1 gap-y-5 lg:grid-cols-2 lg:gap-x-8";
export const CardList = ({ cards }: { cards: CardData[] }) => <ul className={cardGrid}>{cards.map((c) => <li key={c.id} className={cardRow}><RecipeCard card={c} /></li>)}</ul>;
/** A sideways row. Part of the next card shows, which hints that there is more. */
export function CardStrip({ cards }: { cards: CardData[] }) {
  return <ul className="no-bar -mx-4 flex snap-x scroll-px-4 gap-3.5 overflow-x-auto px-4 py-1">{cards.map((c) => <li key={c.id} className="w-(--tile-width) max-w-[80%] shrink-0 snap-start"><RecipeCard card={c} look="tile" /></li>)}</ul>;
}
