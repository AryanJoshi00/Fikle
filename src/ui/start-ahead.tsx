"use client";
import Link from "next/link";
import { startedAheadAction } from "@/actions/food";
import { useMessages, useRun } from "./messages";
import { Button, Notice, Section, textLink } from "./parts";

export interface AheadCard { dish: string; recipeId: string; what: string; name: string; when: string; why: string }
/** HOM-11. The words come ready made from the server. */
function One({ a }: { a: AheadCard }) {
  const { run } = useMessages(), [go, busy] = useRun();
  return (
    <Notice icon="clock">
      <p><strong>{a.when}: {a.what}</strong></p><p>{a.why}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button look="second" busy={busy} aria-label={`I’ve started this: ${a.what} for ${a.name}`} onClick={() => void go(() => startedAheadAction(a.dish, true), { done: "Great. We won’t remind you again.", undo: () => run(() => startedAheadAction(a.dish, false)) })}>I’ve started this</Button>
        <Link href={`/recipe/${a.recipeId}`} className={textLink} aria-label={`Open recipe: ${a.name}`}>Open recipe</Link>
      </div>
    </Notice>
  );
}
export const StartAhead = ({ items }: { items: AheadCard[] }) => (items.length ? <Section title="Get ready ahead"><ul className="space-y-3">{items.map((a) => <li key={a.dish}><One a={a} /></li>)}</ul></Section> : null);
