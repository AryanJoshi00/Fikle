"use client";
import { useRouter } from "next/navigation";
import { startTransition, useOptimistic } from "react";
import { Choice, Choices } from "@/ui/parts";

/** K7: what is already cooked. */
export function LeftoverPick({ options, chosen }: { options: { id: string; name: string }[]; chosen: string[] }) {
  // A tick shows at once, and the next one counts from it, even before the page has caught up.
  const router = useRouter(), [picked, setPicked] = useOptimistic(chosen);
  const flip = (id: string) => startTransition(() => { const next = picked.includes(id) ? picked.filter((c) => c !== id) : [...picked, id]; setPicked(next); router.replace(`/kitchen/leftovers${next.length ? `?with=${next.join(",")}` : ""}`, { scroll: false }); });
  return <Choices legend="What do you have left?" hint="Tick what’s already cooked.">{options.map((o) => <Choice key={o.id} type="checkbox" checked={picked.includes(o.id)} onChange={() => flip(o.id)}>{o.name}</Choice>)}</Choices>;
}
