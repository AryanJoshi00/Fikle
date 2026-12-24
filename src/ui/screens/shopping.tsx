"use client";
import { startTransition, useOptimistic, useState } from "react";
import { boughtAction, removeAddedAction, removeOwnAction, restoreOwnAction, saveOwnAction, tickAction, tickOwnAction } from "@/actions/food";
import { useMessages, useRun } from "@/ui/messages";
import { Button, cx, Field, FieldError, IconButton, input, Section, Tag } from "@/ui/parts";
import { Sheet, useCloseSheet } from "@/ui/sheet";

export interface Line { id: string; name: string; text: string; ticked: boolean; optional: boolean; changed: boolean; from: string[]; note?: string; added: boolean }
export interface Own { id: string; name: string; amount?: string; ticked: boolean }
export interface ListData { week: string; main: { category: string; items: Line[] }[]; check: Line[]; basics: Line[]; covered: string[]; own: Own[]; text: string }
type Open = { kind: "own"; item?: Own } | { kind: "bought" } | { kind: "copy" };

/** P5 */
function OwnForm({ week, item }: { week: string; item: Own | undefined }) {
  const close = useCloseSheet(), { run } = useMessages(), [go, busy] = useRun();
  const [name, setName] = useState(item?.name ?? ""), [amount, setAmount] = useState(item?.amount ?? ""), [error, setError] = useState("");
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const r = await go(() => saveOwnAction(week, item?.id, { name, amount }), { quiet: true }); if (r.ok) close(); else setError(r.message); }}>
      <Field label="Item"><input className={input} value={name} maxLength={80} onChange={(e) => { setName(e.target.value); setError(""); }} /></Field>
      <Field label="Amount (optional)"><input className={input} value={amount} maxLength={40} placeholder="For example, 2 packets" onChange={(e) => setAmount(e.target.value)} /></Field>
      <FieldError>{error}</FieldError>
      <Button type="submit" wide busy={busy}>{item ? "Save" : "Add to list"}</Button>
      {item && <Button look="danger" wide onClick={() => close(() => void run(() => removeOwnAction(week, item.id), { done: `${item.name} removed`, undo: () => restoreOwnAction(week, item) }))}>Remove</Button>}
    </form>
  );
}
function Bought({ week, n }: { week: string; n: number }) {
  const close = useCloseSheet(), { run } = useMessages();
  return <div className="space-y-3"><p>{n} ticked item{n === 1 ? "" : "s"} will move to your kitchen. Your own items stay on the list.</p><Button wide onClick={() => close(() => void run(() => boughtAction(week), { done: "Added to your kitchen" }))}>Add to my kitchen</Button><Button wide look="second" onClick={() => close()}>Cancel</Button></div>;
}

/** P4 */
export function ShoppingScreen({ list }: { list: ListData }) {
  const { run, say } = useMessages(), [open, setOpen] = useState<Open | null>(null);
  // Ticks show at once and go back by themselves if saving fails.
  const [ticks, setTick] = useOptimistic<Record<string, boolean>, [string, boolean]>({}, (s, [id, on]) => ({ ...s, [id]: on }));
  const on = (x: { id: string; ticked: boolean }) => ticks[x.id] ?? x.ticked;
  const flip = (id: string, to: boolean, own: boolean) => startTransition(async () => { setTick([id, to]); await run(() => (own ? tickOwnAction(list.week, id, to) : tickAction(list.week, id, to))); });
  const everything = [...list.main.flatMap((g) => g.items), ...list.check], bought = [...everything, ...list.basics].filter(on).length;
  const copy = async () => { try { await navigator.clipboard.writeText(list.text); say("List copied"); } catch { setOpen({ kind: "copy" }); } };
  const box = "size-6 shrink-0 accent-accent";
  const rows = (xs: Line[]) => <ul>{xs.map((i) => (
    <li key={i.id} className="flex items-start border-b border-line last:border-0">
      <label className="flex min-h-12 min-w-0 flex-1 items-start gap-3 py-3"><input type="checkbox" className={box} checked={on(i)} onChange={() => flip(i.id, !on(i), false)} />
        <span className="min-w-0 flex-1"><span className={cx(on(i) && "text-muted line-through")}>{i.name} <strong>{i.text}</strong></span>
          {i.note && <span className="block text-small">{i.note}</span>}<span className="block text-small text-muted">For {i.from.join(", ")}</span>
          {(i.optional || i.changed) && <span className="mt-1 flex gap-1">{i.optional && <Tag>Optional</Tag>}{i.changed && <Tag>Amount changed</Tag>}</span>}</span></label>
      {i.added && <IconButton icon="close" label={`Remove ${i.name}`} onClick={() => void run(() => removeAddedAction(list.week, i.id), { done: `${i.name} removed` })} />}
    </li>))}</ul>;
  return (
    <>
      {list.main.map((g) => <Section key={g.category} title={g.category}>{rows(g.items)}</Section>)}
      {list.check.length > 0 && <Section title="Please check"><p className="-mt-2 text-muted">You may already have enough of these.</p>{rows(list.check)}</Section>}
      <Section title="Your own items">
        {list.own.length > 0 && <ul>{list.own.map((o) => (
          <li key={o.id} className="flex items-center border-b border-line last:border-0"><label className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2"><input type="checkbox" className={box} checked={on(o)} onChange={() => flip(o.id, !on(o), true)} /><span className={cx("min-w-0", on(o) && "text-muted line-through")}>{o.name} {o.amount && <strong>{o.amount}</strong>}</span></label>
            <Button look="quiet" aria-haspopup="dialog" aria-label={`Edit ${o.name}`} onClick={() => setOpen({ kind: "own", item: o })}>Edit</Button></li>))}</ul>}
        <Button look="second" icon="plus" wide className="mt-2" aria-haspopup="dialog" onClick={() => setOpen({ kind: "own" })}>Add an item</Button>
      </Section>
      {list.covered.length > 0 && <p className="mt-6 text-muted">Already in your kitchen: {list.covered.join(", ")}.</p>}
      {list.basics.length > 0 && <details className="mt-6 rounded-card border border-line px-4"><summary className="min-h-12 py-3 font-semibold">Make sure you have ({list.basics.length})</summary>{rows(list.basics)}</details>}
      <div className="mt-8 space-y-2">
        <Button wide look="second" onClick={() => void copy()} disabled={!list.text}>Copy list</Button>
        <Button wide look="second" disabled={!bought} aria-haspopup="dialog" onClick={() => setOpen({ kind: "bought" })}>Add ticked items to my kitchen</Button>
      </div>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open?.kind === "bought" ? "Finished shopping?" : open?.kind === "copy" ? "Copy your list" : open?.kind === "own" && open.item ? "Edit item" : "Add an item"}>
        {open?.kind === "own" && <OwnForm week={list.week} item={open.item} />}
        {open?.kind === "bought" && <Bought week={list.week} n={bought} />}
        {open?.kind === "copy" && <Field label="Select the text and copy it"><textarea readOnly rows={12} className={input} value={list.text} onFocus={(e) => e.target.select()} /></Field>}
      </Sheet>
    </>
  );
}
