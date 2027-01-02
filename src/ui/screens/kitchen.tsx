"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type Dispatch, type SetStateAction } from "react";
import { addIngredientAction, addManyAction, addMissingAction, addNoteAction, chooseStaplesAction, dateIngredientAction, editIngredientAction, finishIngredientAction, removeIngredientAction, removeNoteAction, restoreIngredientAction } from "@/actions/food";
import type { FoodOption, MatchCard } from "@/server/views";
import { amountText } from "@/domain/measure";
import { useMessages, useRun } from "@/ui/messages";
import { useAppInfo } from "@/ui/navigation";
import { Button, cx, ChipButton, Choice, Choices, Field, FieldError, IconButton, input, Row, Section, Tag, textLink } from "@/ui/parts";
import { FoodPicker } from "@/ui/food-picker";
import { RecipeCard } from "@/ui/recipes";
import { Sheet, useCloseSheet } from "@/ui/sheet";

export interface Item { id: string; name: string; category: string; quantity?: number; unit?: string; finished: boolean; /** The date the person gave, and how to say it (KIT-17). */ useBy?: string; useByText?: string; due?: "soon" | "past" }
const UNITS = [["g", "g"], ["kg", "kg"], ["ml", "ml"], ["l", "litres"], ["piece", "pieces"], ["cup", "cups"], ["tbsp", "tbsp"], ["tsp", "tsp"], ["clove", "cloves"], ["sprig", "sprigs"]] as const;
const textOf = (i: Item) => (i.quantity === undefined || !i.unit ? "" : amountText(i.quantity, i.unit as Parameters<typeof amountText>[1]));

/** K4 */
function Edit({ item, back }: { item: Item; back?: () => void }) {
  const close = useCloseSheet(), { run } = useMessages(), [go, busy] = useRun();
  const [quantity, setQuantity] = useState(item.quantity === undefined ? "" : String(item.quantity)), [unit, setUnit] = useState(item.unit ?? "g"), [useBy, setUseBy] = useState(item.useBy ?? ""), [error, setError] = useState("");
  const save = async () => {
    const n = Number(quantity.replace(",", "."));
    if (quantity.trim() && !(n > 0)) { setError("Enter an amount above 0, or leave it empty."); return; }
    const r = await go(() => editIngredientAction(item.id, quantity.trim() ? { quantity: n, unit } : undefined), { quiet: true });
    if (!r.ok) { setError(r.message); return; }
    if (useBy !== (item.useBy ?? "")) { const t = await go(() => dateIngredientAction(item.id, useBy || undefined), { quiet: true }); if (!t.ok) { setError(t.message); return; } }
    if (back) back(); else close();
  };
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <label className="min-w-0 flex-1"><span className="font-semibold">Amount (optional)</span><input className={`${input} mt-1`} inputMode="decimal" autoComplete="off" value={quantity} maxLength={8} onChange={(e) => { setQuantity(e.target.value); setError(""); }} /></label>
        <label className="min-w-0 flex-1"><span className="font-semibold">Unit</span><select className={`${input} mt-1`} value={unit} onChange={(e) => setUnit(e.target.value)}>{UNITS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>
      <div><Field label="Use by (optional)" hint="From the packet, or your own guess. We’ll suggest dishes before then."><input type="date" className={input} value={useBy} onChange={(e) => { setUseBy(e.target.value); setError(""); }} /></Field>{useBy && <Button look="quiet" className="px-0!" onClick={() => setUseBy("")}>Clear date</Button>}</div>
      <FieldError>{error}</FieldError>
      <Button wide busy={busy} onClick={() => void save()}>Save</Button>
      {back ? <Button look="quiet" wide onClick={back}>Back to adding</Button> : <>
        <Button look="second" wide onClick={() => close(() => void run(() => finishIngredientAction(item.id, true), { done: `${item.name} marked as finished`, undo: () => restoreIngredientAction({ ingredient: item.id, ...(item.quantity === undefined ? {} : { quantity: item.quantity, unit: item.unit }), ...(item.useBy ? { useBy: item.useBy } : {}) }) }))}>I’ve finished this</Button>
        <Button look="danger" wide onClick={() => close(() => void run(() => removeIngredientAction(item.id), { done: `${item.name} removed`, undo: (was) => restoreIngredientAction(was) }))}>Remove</Button></>}
    </div>
  );
}

/** K3. Stays open so that several things can be added in one go (KIT-02). */
interface Added { foods: string[]; notes: string[] }
function Add({ foods, items, done, setDone, onEdit }: { foods: FoodOption[]; items: Item[]; done: Added; setDone: Dispatch<SetStateAction<Added>>; onEdit: (i: Item) => void }) {
  const { run } = useMessages(), close = useCloseSheet();
  const { foods: added, notes } = done, [error, setError] = useState("");
  const setAdded = (f: (a: string[]) => string[]) => setDone((d) => ({ ...d, foods: f(d.foods) })), setNotes = (f: (a: string[]) => string[]) => setDone((d) => ({ ...d, notes: f(d.notes) }));
  const byId = (id: string): Item => items.find((i) => i.id === id) ?? { id, name: foods.find((f) => f.id === id)?.name ?? id, category: "", finished: false };
  const add = async (f: FoodOption) => {
    setError("");
    if (items.some((i) => i.id === f.id && !i.finished)) { onEdit(byId(f.id)); return; }
    setAdded((a) => [f.id, ...a.filter((x) => x !== f.id)]);
    const r = await run(() => addIngredientAction(f.id), { quiet: true });
    if (!r.ok) { setAdded((a) => a.filter((x) => x !== f.id)); setError(`${f.name} wasn’t added. ${r.message}`); }
  };
  /** For something picked by mistake. */
  const take = async (id: string, name: string) => { setError(""); const r = await run(() => removeIngredientAction(id), { quiet: true }); if (r.ok) setAdded((a) => a.filter((x) => x !== id)); else setError(`${name} wasn’t removed. ${r.message}`); };
  const note = async (text: string) => { setError(""); const r = await run(() => addNoteAction(text), { quiet: true }); if (r.ok) setNotes((n) => [...n, text]); else setError(r.message); };
  return (
    <div className="min-h-[50dvh] space-y-4">
      <FoodPicker label="Ingredient" placeholder="For example, paneer or baingan" foods={foods} chosen={[]} onPick={(f) => void add(f)} onUnknown={(t) => void note(t)} />
      <FieldError>{error}</FieldError>
      {(added.length > 0 || notes.length > 0) && <div><h3 className="font-semibold">Added</h3><ul>{added.map((id) => { const i = byId(id); return <Row key={id}><span className="flex-1 py-2">{i.name} <span className="text-muted">{textOf(i)}</span></span><Button look="quiet" className="px-0!" aria-label={`Set amount for ${i.name}`} onClick={() => onEdit(i)}>Set amount</Button><IconButton icon="close" label={`Remove ${i.name}`} onClick={() => void take(id, i.name)} /></Row>; })}{notes.map((n) => <Row key={`n-${n}`}><span className="flex-1 py-2">{n} <span className="text-muted">(note, not used for matching)</span></span></Row>)}</ul></div>}
      <Button wide onClick={() => close()}>Done</Button>
    </div>
  );
}

/** K1 */
export function KitchenList({ items, staples, notes, foods }: { items: Item[]; staples: string[]; notes: string[]; foods: FoodOption[] }) {
  const { run } = useMessages();
  const [sheet, setSheet] = useState<{ step: "add" | "edit"; item?: Item; adding: boolean } | null>(null);
  const [done, setDone] = useState<Added>({ foods: [], notes: [] }); // kept here so it survives setting an amount
  const here = items.filter((i) => !i.finished), gone = items.filter((i) => i.finished);
  const current = sheet?.item && (items.find((i) => i.id === sheet.item!.id) ?? sheet.item);
  return (
    <>
      <Button wide icon="plus" className="mt-6" aria-haspopup="dialog" onClick={() => { setDone({ foods: [], notes: [] }); setSheet({ step: "add", adding: true }); }}>Add ingredients</Button>
      {[...new Set(here.map((i) => i.category))].map((c) => (
        <Section key={c} title={c}><ul className="flex flex-wrap gap-2">{here.filter((i) => i.category === c).map((i) => (
          <li key={i.id} className="max-w-full"><ChipButton aria-haspopup="dialog" onClick={() => setSheet({ step: "edit", item: i, adding: false })}><span className="min-w-0 font-semibold">{i.name}</span>{i.quantity !== undefined && <span className="shrink-0 text-muted">{textOf(i)}</span>}{i.useByText && <span className={cx("shrink-0 rounded-small px-1.5 text-small", i.due ? "bg-haldi" : "bg-surface")}>{i.useByText}</span>}<span className="sr-only">Edit</span></ChipButton></li>))}</ul></Section>))}
      <Section title="Staples you keep" action={<Link className={textLink} href="/kitchen/staples">Edit staples</Link>}><p className="text-muted">{staples.join(", ") || "None ticked yet."}</p></Section>
      {gone.length > 0 && <Section title="Finished"><ul>{gone.map((i) => (
        <Row key={i.id}><span className="flex-1 text-muted">{i.name}</span><Button look="quiet" aria-label={`I have it again: ${i.name}`} onClick={() => void run(() => finishIngredientAction(i.id, false), { done: `${i.name} is back in your kitchen` })}>I have it again</Button>
          <IconButton icon="close" label={`Remove ${i.name}`} onClick={() => void run(() => removeIngredientAction(i.id), { done: `${i.name} removed`, undo: (was) => restoreIngredientAction(was) })} /></Row>))}</ul></Section>}
      {notes.length > 0 && <Section title="Notes"><p className="text-small text-muted">Not used for matching.</p><ul>{notes.map((n) => <Row key={n}><span className="min-w-0 flex-1 break-words">{n}</span><IconButton icon="close" label={`Remove note ${n}`} onClick={() => void run(() => removeNoteAction(n), { done: "Note removed", undo: () => addNoteAction(n) })} /></Row>)}</ul></Section>}
      <Sheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet?.step === "edit" ? current?.name ?? "" : "Add ingredients"}>
        {sheet?.step === "add" && <Add foods={foods} items={items} done={done} setDone={setDone} onEdit={(item) => setSheet({ step: "edit", item, adding: true })} />}
        {sheet?.step === "edit" && current && <Edit key={current.id} item={current} {...(sheet.adding ? { back: () => setSheet({ step: "add", adding: true }) } : {})} />}
      </Sheet>
    </>
  );
}

/** K2 */
export function Staples({ options, ticked, first }: { options: { id: string; name: string; spice: boolean }[]; ticked: string[]; first: boolean }) {
  const router = useRouter(), [go, busy] = useRun(), [chosen, setChosen] = useState(ticked);
  return (
    <>
      <div className="space-y-8">{([["Everyday food", false], ["Spices and dried herbs", true]] as const).map(([title, spice]) => <Choices key={title} legend={title}>{options.filter((o) => o.spice === spice).map((o) => <Choice key={o.id} type="checkbox" checked={chosen.includes(o.id)} onChange={() => setChosen(chosen.includes(o.id) ? chosen.filter((c) => c !== o.id) : [...chosen, o.id])}>{o.name}</Choice>)}</Choices>)}</div>
      <Button wide className="sticky bottom-[calc(var(--dock)+0.75rem)] mt-8" busy={busy} onClick={async () => { if ((await go(() => chooseStaplesAction(chosen), first ? {} : { done: "Staples saved" })).ok) router.replace("/kitchen"); }}>{first ? "Continue to my kitchen" : "Save staples"}</Button>
    </>
  );
}

/** K5 rows: what is at home, what is missing, and one tap to shop for it (KIT-08 to KIT-10). */
export function MatchRow({ card }: { card: MatchCard }) {
  const [go, busy] = useRun(), { servings } = useAppInfo();
  return (
    <RecipeCard card={card}>
      {/* One round tin for each thing the dish needs, filled when it is at home. The words say the same. */}
      <span aria-hidden="true" className="mb-1.5 flex flex-wrap gap-1">{Array.from({ length: card.needed }, (_, i) => <span key={i} className={cx("size-3.5 rounded-round border-2", i < card.have ? "border-leaf bg-leaf" : "border-edge")} />)}</span>
      <p className="text-small"><strong>You have {card.have} of {card.needed}.</strong> {card.missing.length ? `Missing: ${card.missing.map((x) => x.name.toLowerCase()).join(", ")}` : "Nothing missing."}</p>
      {[...card.using, ...card.needMore].map((t) => <p key={t} className="text-small text-muted">{t}</p>)}
      {card.listed ? <p className="mt-2"><Tag tone="leaf">On your shopping list</Tag></p> : card.missing.length > 0 && <Button look="second" icon="list" wide className="mt-3" busy={busy} aria-label={`Add missing to shopping list for ${card.name}`} onClick={() => void go(() => addMissingAction(card.id, card.missing.map((x) => x.id), servings), { done: "Added to this week’s shopping list" })}>Add missing to shopping list</Button>}
    </RecipeCard>
  );
}
/** K6: a one-off list that never touches the saved kitchen unless asked (KIT-12). */
export function QuickPick({ foods, chosen, staples }: { foods: FoodOption[]; chosen: string[]; staples: boolean }) {
  const router = useRouter(), [go, busy] = useRun();
  const show = (ids: string[], s: boolean) => router.replace(`/kitchen/quick?with=${ids.join(",")}${s ? "&staples=1" : ""}`, { scroll: false });
  return (
    <div className="mt-4 space-y-4">
      <FoodPicker label="What do you want to use?" foods={foods} chosen={chosen} onPick={(f) => show([...chosen, f.id], staples)} />
      {chosen.length > 0 && <ul aria-label="Using" className="flex flex-wrap gap-2">{chosen.map((id) => { const n = foods.find((f) => f.id === id)?.name ?? id; return <li key={id}><ChipButton remove aria-label={`Remove ${n}`} onClick={() => show(chosen.filter((c) => c !== id), staples)}>{n}</ChipButton></li>; })}</ul>}
      <Choice type="checkbox" checked={staples} onChange={() => show(chosen, !staples)}>Include my staples</Choice>
      {chosen.length > 0 && <Button look="second" wide busy={busy} onClick={() => void go(() => addManyAction(chosen), { done: (n) => (n ? `${n} added to your kitchen` : "These are already in your kitchen") })}>Add these to my kitchen</Button>}
    </div>
  );
}
