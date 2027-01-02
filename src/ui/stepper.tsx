"use client";
import { IconButton } from "./parts";

/** Servings, 1 to 12 (RCP-04). */
export function Servings({ value, onChange, label = "Servings", many = "servings" }: { value: number; onChange: (n: number) => void; label?: string; many?: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="flex-1 font-semibold">{label}</span>
      <IconButton icon="minus" label={`Fewer ${many}`} className="bg-tint text-accent disabled:opacity-40" disabled={value <= 1} onClick={() => onChange(value - 1)} />
      <output aria-live="polite" className="min-w-8 text-center text-title font-semibold">{value}</output>
      <IconButton icon="plus" label={`More ${many}`} className="bg-tint text-accent disabled:opacity-40" disabled={value >= 12} onClick={() => onChange(value + 1)} />
    </div>
  );
}
