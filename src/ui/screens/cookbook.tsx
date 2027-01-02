"use client";
import Link from "next/link";
import { useState } from "react";
import { normalise } from "@/domain/ingredients";
import type { Card } from "@/server/views";
import { Button, Empty, input } from "@/ui/parts";
import { cardGrid, cardRow, RecipeCard } from "@/ui/recipes";
import { RemoveSaved } from "./remove-saved";

export type Saved = { blocked: false; card: Card } | { blocked: true; id: string; name: string };
const nameOf = (s: Saved) => (s.blocked ? s.name : s.card.name);
/** C1 */
export function Cookbook({ saved }: { saved: Saved[] }) {
  const [text, setText] = useState(""), [az, setAz] = useState(false);
  const words = normalise(text).split(" ").filter(Boolean);
  const list = saved.filter((s) => { const hay = normalise(`${nameOf(s)} ${s.blocked ? "" : `${s.card.cuisine} ${s.card.tags.join(" ")}`}`); return words.every((w) => hay.includes(w)); });
  if (az) list.sort((a, b) => nameOf(a).localeCompare(nameOf(b), "en"));
  return (
    <>
      <div className="mt-4 flex flex-wrap gap-2"><input type="search" aria-label="Search saved recipes" placeholder="Search saved recipes" className={`${input} flex-1 basis-40`} value={text} onChange={(e) => setText(e.target.value)} /><Button look="second" onClick={() => setAz(!az)}>{az ? "A to Z" : "Newest first"}<span className="sr-only">. Change order</span></Button></div>
      <p role="status" className="mt-4 mb-5 text-muted">{words.length ? `${list.length} of ${saved.length}` : saved.length} saved recipe{saved.length === 1 ? "" : "s"}</p>
      {!list.length && <Empty title="No saved recipe matches" action={<Button onClick={() => setText("")}>Clear search</Button>} />}
      <h2 className="sr-only">Saved recipes</h2>
      <ul className={cardGrid}>{list.map((s) => (s.blocked
        ? <li key={s.id} className={`${cardRow} flex flex-wrap items-center gap-2`}><div className="min-w-0 flex-1 basis-40"><Link prefetch={false} href={`/recipe/${s.id}`} className="font-semibold text-muted underline underline-offset-4">{s.name}</Link><p className="text-small">Unavailable: doesn’t fit your profile</p></div><RemoveSaved id={s.id} name={s.name} look="quiet" /></li>
        : <li key={s.card.id} className={cardRow}><RecipeCard card={s.card} /></li>))}</ul>
    </>
  );
}
