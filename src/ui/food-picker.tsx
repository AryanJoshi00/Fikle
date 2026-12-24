"use client";
import { useId, useMemo, useState } from "react";
import { normalise } from "@/domain/ingredients";
import type { FoodOption } from "@/server/views";
import { cx, input } from "./parts";

/** Search and choose from Fickle's ingredient list, by any of its names (brinjal, eggplant, baingan). */
export function FoodPicker({ foods, chosen, onPick, onUnknown, label, placeholder = "Search ingredients" }: {
  foods: FoodOption[]; chosen: readonly string[]; label: string; placeholder?: string; onPick: (f: FoodOption) => void;
  /** What to offer when nothing matches, such as keeping a note. Without it, a plain message shows. */
  onUnknown?: (text: string) => void;
}) {
  const [text, setText] = useState(""), [said, setSaid] = useState("");
  const id = useId();
  const words = useMemo(() => foods.map((f) => ({ f, names: [f.name, ...f.also].map((n) => ({ n, key: normalise(n) })) })), [foods]);
  const q = normalise(text);
  const found = useMemo(() => {
    if (!q) return [];
    return words.flatMap(({ f, names }) => {
      const best = names.map((x, i) => ({ x, score: (x.key === q ? 0 : x.key.startsWith(q) ? 1 : x.key.includes(` ${q}`) ? 2 : 9) + (i ? 0.5 : 0) })).sort((a, b) => a.score - b.score)[0]!;
      return best.score < 9 ? [{ f, score: best.score, other: best.x.n === f.name ? undefined : best.x.n }] : [];
    }).sort((a, b) => a.score - b.score || a.f.name.localeCompare(b.f.name)).slice(0, 6);
  }, [q, words]);
  const pick = (f: FoodOption) => { if (!chosen.includes(f.id)) onPick(f); setSaid(`${f.name} added`); setText(""); };

  return (
    <div>
      <label htmlFor={id} className="font-semibold">{label}</label>
      <input id={id} className={cx(input, "mt-1.5")} type="search" autoComplete="off" autoCapitalize="none" enterKeyHint="done" placeholder={placeholder} value={text} maxLength={60}
        onChange={(e) => { setText(e.target.value); setSaid(""); }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const f = found.find((x) => !chosen.includes(x.f.id)); if (f) pick(f.f); } }} />
      <p role="status" className="sr-only">{said || (text.trim() ? `${found.length} found` : "")}</p>
      {text.trim() !== "" && (
        <ul className="mt-2 overflow-hidden rounded-control bg-soft">
          {found.map(({ f, other }) => (
            <li key={f.id} className="border-b border-line last:border-0">
              <button type="button" disabled={chosen.includes(f.id)} className="min-h-12 w-full px-4 py-2 text-left disabled:text-muted" onClick={() => pick(f)}>
                {f.name}{other && <span className="text-muted"> ({other})</span>}{chosen.includes(f.id) && ", already added"}
              </button>
            </li>
          ))}
          {!found.length && (
            <li className="px-4 py-3"><p className="text-muted">“{text.trim()}” isn’t in Fickle’s ingredient list.</p>
              {onUnknown && <button type="button" className="min-h-11 text-left font-semibold underline underline-offset-4" onClick={() => { onUnknown(text.trim()); setText(""); }}>Keep it as a note</button>}</li>
          )}
        </ul>
      )}
    </div>
  );
}
