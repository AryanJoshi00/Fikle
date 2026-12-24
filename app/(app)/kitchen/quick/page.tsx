import type { Metadata } from "next";
import { oneTimeKitchen } from "@/domain/matching";
import { me } from "@/server/app";
import { asAccount } from "@/server/db";
import { onThisWeeksList } from "@/server/service";
import { foodOptions } from "@/server/views";
import { Top } from "@/ui/navigation";
import { QuickPick } from "@/ui/screens/kitchen";
import { Matches } from "@/ui/screens/matches";
import { CatchUp } from "@/ui/catch-up";

export const metadata: Metadata = { title: "Use a few ingredients" };
/** K6 */
export default async function Quick({ searchParams }: PageProps<"/kitchen/quick">) {
  const m = await me(), p = await searchParams, person = m.d.person;
  const chosen = [...new Set(String(p["with"] ?? "").split(","))].filter((id) => m.x.catalogue.ingredients.get(id)).slice(0, 40), staples = p["staples"] === "1";
  const onList = await asAccount(m.x.db, m.x.accountId, (q) => onThisWeeksList(q, m.x, m.d));
  return (
    <>
      <Top title="Use a few ingredients" back="/kitchen" />
      <QuickPick foods={foodOptions(m)} chosen={chosen} staples={staples} />
      {chosen.length > 0 ? <Matches m={m} onList={onList} person={{ ...person, kitchen: oneTimeKitchen(chosen, person.kitchen, staples) }} /> : <p className="mt-6 text-muted">Add one or more ingredients. This won’t change your saved kitchen.</p>}
      <CatchUp />
    </>
  );
}
