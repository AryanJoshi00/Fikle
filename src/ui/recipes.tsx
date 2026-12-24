"use client";
import Link from "next/link";
import { startTransition, useOptimistic, useState, type ReactNode } from "react";
import type { Card as CardData } from "@/server/views";
import { neverRecommendAction, notNowAction, planDishAction, restoreSavedAction, saveRecipeAction, undoNotNowAction, unsaveRecipeAction } from "@/actions/food";
import { useMessages } from "./messages";
import { useAppInfo } from "./navigation";
import { Button, Choice, Choices, cx, Field, FieldError, IconButton, input, Photo, Tag } from "./parts";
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
export function PlanForm({ start, button, onSubmit, servings }: {
  start: { date: string; meal: string }; button: string; servings?: number; onSubmit: (date: string, meal: string, servings: number) => Promise<string | undefined>;
}) {
  const { days, meals } = useAppInfo();
  const [date, setDate] = useState(days.some((d) => d.date === start.date) ? start.date : days[0]!.date);
  const [meal, setMeal] = useState(start.meal), [n, setN] = useState(servings ?? 2);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const offered = meals.some((m) => m.value === meal) ? meals : [...meals, { value: meal, label: meal[0]!.toUpperCase() + meal.slice(1) }];
  return (
    <div className="space-y-5">
      <Field label="Day"><select className={input} value={date} onChange={(e) => setDate(e.target.value)}>{days.map((d) => <option key={d.date} value={d.date}>{d.label}</option>)}</select></Field>
      <Choices legend="Meal">{offered.map((m) => <Choice key={m.value} type="radio" name="meal" checked={meal === m.value} onChange={() => setMeal(m.value)}>{m.label}</Choice>)}</Choices>
      {servings !== undefined && <Servings value={n} onChange={setN} />}
      <FieldError>{error}</FieldError>
      <Button wide busy={busy} onClick={async () => { setBusy(true); setError(""); setError(await onSubmit(date, meal, n) ?? ""); setBusy(false); }}>{button}</Button>
    </div>
  );
}
export function AddToPlan({ recipe, servings }: { recipe: { id: string; planMeal: string }; servings?: number }) {
  const info = useAppInfo(), { run, say } = useMessages(), close = useCloseSheet();
  return (
    <PlanForm start={{ date: info.today, meal: recipe.planMeal }} servings={servings ?? info.servings} button="Add to plan" onSubmit={async (date, meal, n) => {
      const r = await run(() => planDishAction(date, meal, recipe.id, n), { quiet: true });
      if (!r.ok) return r.message;
      close(() => say(`Added to ${meal}, ${info.days.find((d) => d.date === date)?.label ?? date}`));
      return undefined;
    }} />
  );
}

const REASONS = [["too_long", "Too long"], ["too_difficult", "Too difficult"], ["missing_ingredients", "Missing ingredients"], ["not_in_the_mood", "Not in the mood"], ["other", "Other"]] as const;
const menuRow = "flex min-h-12 w-full items-center border-b border-line py-3 text-left last:border-0";

/** H2: what can be done with a suggested recipe. */
function Menu({ card, step, setStep }: { card: CardData; step: Step; setStep: (s: Step) => void }) {
  const { run } = useMessages(), close = useCloseSheet();
  const [on, toggle] = useSave(card.id, card.name, card.saved);
  const [reason, setReason] = useState<string>();
  if (step === "plan") return <AddToPlan recipe={card} />;
  if (step === "not_now") {
    return (
      <div className="space-y-5">
        <Choices legend="Why? (optional)" hint="This hides the recipe from Home for 7 days.">{REASONS.map(([v, l]) => <Choice key={v} type="radio" name="reason" checked={reason === v} onChange={() => setReason(v)}>{l}</Choice>)}</Choices>
        <Button wide onClick={() => close(() => void run(() => notNowAction(card.id, reason), { done: `${card.name} is hidden for 7 days`, undo: () => undoNotNowAction(card.id) }))}>Hide for 7 days</Button>
      </div>
    );
  }
  return (
    <div>
      <button type="button" className={menuRow} onClick={() => close(toggle)}>{on ? "Remove from Cookbook" : "Save to Cookbook"}</button>
      <button type="button" className={menuRow} onClick={() => setStep("plan")}>Add to plan</button>
      <button type="button" className={menuRow} onClick={() => setStep("not_now")}><span>Not now<span className="block text-small text-muted">Hide from Home for 7 days</span></span></button>
      <button type="button" className={menuRow} onClick={() => close(() => void run(() => neverRecommendAction(card.id, true), { done: `${card.name} won't be suggested again`, undo: () => neverRecommendAction(card.id, false) }))}>
        <span>Never recommend<span className="block text-small text-muted">You can undo this in your profile</span></span>
      </button>
    </div>
  );
}
type Step = "menu" | "plan" | "not_now";
export function MoreButton({ card }: { card: CardData }) {
  const [step, setStep] = useState<Step | null>(null);
  return (
    <>
      <IconButton icon="more" label={`More for ${card.name}`} aria-haspopup="dialog" onClick={() => setStep("menu")} />
      <Sheet open={step !== null} onClose={() => setStep(null)} title={step === "plan" ? `Plan ${card.name}` : step === "not_now" ? "Not now" : card.name}>{step && <Menu card={card} step={step} setStep={setStep} />}</Sheet>
    </>
  );
}

/** THE recipe card (HOM-07). `lead` is the large one on Home, `row` the compact one in lists. */
export function RecipeCard({ card, look = "row", children }: { card: CardData; look?: "lead" | "tile" | "row"; children?: ReactNode }) {
  const row = look === "row";
  return (
    <article className={cx("relative overflow-hidden rounded-card border border-line bg-surface", look === "tile" && "h-full")}>
      <div className={cx(row && "flex")}>
        <Photo photo={card.photo} eager={look === "lead"} {...(look === "lead" ? {} : { width: row ? "6rem" : "15rem" })} className={row ? "w-24 shrink-0" : look === "lead" ? "aspect-[16/10] w-full" : "aspect-[4/3] w-full"} />
        <div className="min-w-0 flex-1 p-3">
          <div className="flex items-start gap-1">
            <h3 className={cx("min-w-0 flex-1 font-semibold", look === "lead" && "text-heading")}>
              {/* The whole card opens the recipe. The buttons sit above this link. */}
              <Link href={`/recipe/${card.id}`} prefetch={false} className="after:absolute after:inset-0">{card.name}</Link>
            </h3>
            <div className="relative z-1 -mt-2 -mr-2 flex"><SaveButton id={card.id} name={card.name} saved={card.saved} /><MoreButton card={card} /></div>
          </div>
          <p className="text-small text-muted">{card.time} · {card.cuisine}</p>
          {card.reason && <p className="mt-1 text-small font-semibold">{card.reason}</p>}
          <p className="mt-2 flex flex-wrap gap-1">{card.draft && <Tag>Draft</Tag>}{card.tags.map((t) => <Tag key={t}>{t}</Tag>)}{card.note && <Tag>{card.note}</Tag>}</p>
        </div>
      </div>
      {children && <div className="relative z-1 border-t border-line px-3 py-2">{children}</div>}
    </article>
  );
}
export const CardList = ({ cards }: { cards: CardData[] }) => <ul className="space-y-3">{cards.map((c) => <li key={c.id}><RecipeCard card={c} /></li>)}</ul>;
/** A sideways row. Part of the next card shows, which hints that there is more. */
export function CardStrip({ cards }: { cards: CardData[] }) {
  return <ul className="no-bar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1">{cards.map((c) => <li key={c.id} className="w-(--tile-width) max-w-[80%] shrink-0 snap-start"><RecipeCard card={c} look="tile" /></li>)}</ul>;
}

