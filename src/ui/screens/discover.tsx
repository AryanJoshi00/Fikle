"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FILTER_GROUPS, toggleFilter, writeBrowse, type Browse } from "@/domain/filter-url";
import type { Filters } from "@/domain/search";
import { Icon, type IconName } from "@/ui/icons";
import { Button, ChipButton, Choice, Choices, IconButton, input, Photo, type Picture } from "@/ui/parts";
import { Sheet, useCloseSheet } from "@/ui/sheet";

interface Suggestions { recipes: ({ id: string; name: string } & Picture)[]; foods: string[]; search: string[]; cuisines: { id: string; name: string }[] }
const NONE: Suggestions = { recipes: [], foods: [], search: [], cuisines: [] };

const Spot = ({ icon }: { icon: IconName }) => <span className="flex size-10 shrink-0 items-center justify-center rounded-round bg-tint text-accent"><Icon name={icon} className="size-5" /></span>;
/** D2 */
export function SearchBox({ start }: { start: string }) {
  const router = useRouter();
  const [text, setText] = useState(start), [found, setFound] = useState(NONE);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => {
    if (!text.trim()) return;
    const stop = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/suggest?q=${encodeURIComponent(text)}`, { signal: stop.signal }).then((r) => (r.ok ? r.json() as Promise<Suggestions> : NONE)).then(setFound).catch(() => {}); // suggestions are a bonus: searching still works
    }, 150);
    return () => { clearTimeout(t); stop.abort(); };
  }, [text]);
  const shown = text.trim() ? found : NONE;
  const go = (q: string) => router.replace(`/discover?${writeBrowse({ q, filters: {}, sort: "recommended" }) || "show=all"}`);
  const row = "flex min-h-14 w-full items-center gap-3 border-b border-line py-2 text-left";
  return (
    <>
      <form role="search" className="sticky top-0 z-10 -mx-4 flex items-center gap-1 bg-surface px-2 py-2.5" onSubmit={(e) => { e.preventDefault(); go(text.trim()); }}>
        <IconButton icon="back" label="Back" onClick={() => (window.history.length > 1 ? router.back() : router.push("/discover"))} />
        <input ref={box} type="search" enterKeyHint="search" autoComplete="off" aria-label="Search recipes, ingredients or cuisines" placeholder="Recipes, ingredients or cuisines" className={input} value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
        <IconButton icon="search" label="Search" type="submit" />
      </form>
      {!text.trim() && <div className="py-4"><h2 className="text-title font-semibold">Try one of these</h2><div className="mt-3 flex flex-wrap gap-2">{["paneer", "Gujarati breakfast", "no onion garlic"].map((t) => <ChipButton key={t} onClick={() => go(t)}>{t}</ChipButton>)}</div></div>}
      <p role="status" className="sr-only">{text.trim() ? `${shown.recipes.length + shown.foods.length + shown.cuisines.length} suggestions` : ""}</p>
      <ul>
        {shown.recipes.map((r) => <li key={r.id}><Link prefetch={false} href={`/recipe/${r.id}`} className={row}><Photo of={r} width="2.5rem" zoom className="size-10 rounded-round" /><span className="min-w-0 flex-1 font-semibold">{r.name}</span></Link></li>)}
        {shown.foods.map((f, i) => <li key={f}><button type="button" className={row} onClick={() => go(shown.search[i]!)}><Spot icon="search" /><span className="min-w-0 flex-1">{f}</span><span className="text-small text-muted">Ingredient</span></button></li>)}
        {shown.cuisines.map((c) => <li key={c.id}><Link href={`/discover?${writeBrowse({ q: "", filters: { cuisine: [c.id] } as Filters, sort: "recommended" })}`} className={row}><Spot icon="search" /><span className="min-w-0 flex-1">{c.name}</span><span className="text-small text-muted">Cuisine</span></Link></li>)}
      </ul>
    </>
  );
}

/** D4. The number on the button comes from the same search as the results. */
function FilterForm({ browse }: { browse: Browse }) {
  const router = useRouter(), close = useCloseSheet();
  const [filters, setFilters] = useState(browse.filters), [count, setCount] = useState<number | null>(null);
  const query = writeBrowse({ ...browse, filters });
  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/count?${query}`, { signal: stop.signal }).then((r) => r.json() as Promise<{ count: number } | null>).then((r) => setCount(r?.count ?? null)).catch(() => { if (!stop.signal.aborted) setCount(null); });
    return () => stop.abort();
  }, [query]);
  return (
    <div className="space-y-7">
      {FILTER_GROUPS.map((g) => <Choices key={g.id} legend={g.title}>{g.options.map((o) => <Choice key={o.value} type="checkbox" checked={((filters[g.id] ?? []) as string[]).includes(o.value)} onChange={() => setFilters(toggleFilter(filters, g.id, o.value))}>{o.label}</Choice>)}</Choices>)}
      <p className="text-small text-muted">Filters only narrow what fits your profile. They never show hidden recipes.</p>
      <div className="sticky bottom-0 -mx-5 flex flex-wrap gap-2 border-t border-line bg-surface px-5 py-3">
        <Button look="second" onClick={() => setFilters({})}>Clear all</Button>
        <Button className="flex-1" onClick={() => close(() => router.push(`/discover?${query || "show=all"}`))}><span aria-live="polite">{count === null ? "Show recipes" : count === 0 ? "No recipes match" : `Show ${count} recipe${count === 1 ? "" : "s"}`}</span></Button>
      </div>
    </div>
  );
}
export function FilterButton({ browse, active }: { browse: Browse; active: number }) {
  const [open, setOpen] = useState(false);
  return <><Button look="second" icon="filter" aria-haspopup="dialog" onClick={() => setOpen(true)}>Filters{active > 0 && ` (${active})`}</Button><Sheet open={open} onClose={() => setOpen(false)} title="Filters">{open && <FilterForm browse={browse} />}</Sheet></>;
}
