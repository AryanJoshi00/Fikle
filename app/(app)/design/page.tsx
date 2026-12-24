import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isOnline, me } from "@/server/app";
import { card } from "@/server/views";
import { DesignScreen } from "@/ui/screens/design";

export const metadata: Metadata = { title: "Design pieces" };
/** Every shared piece on one page, to check a new design at a glance. Only in the test copy: testers never see it. */
export default async function Design() {
  if (isOnline()) notFound();
  const m = await me(), cards = m.x.catalogue.recipes.slice(0, 3).map((r, i) => card(r, m, i === 0 ? { reason: "You have everything" } : i === 1 ? { note: "Missing: paneer" } : {}));
  return <DesignScreen cards={cards} />;
}
