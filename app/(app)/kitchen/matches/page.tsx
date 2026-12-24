import type { Metadata } from "next";
import { isAtHome } from "@/domain/person";
import { me } from "@/server/app";
import { asAccount } from "@/server/db";
import { onThisWeeksList } from "@/server/service";
import { Seen, Top } from "@/ui/navigation";
import { ButtonLink } from "@/ui/parts";
import { Matches } from "@/ui/screens/matches";

export const metadata: Metadata = { title: "What you can make" };
/** K5 */
export default async function MatchesPage() {
  const m = await me(), { kitchen } = m.d.person;
  const n = new Set([...kitchen.items.filter(isAtHome).map((i) => i.ingredient), ...kitchen.staples]).size;
  const onList = await asAccount(m.x.db, m.x.accountId, (q) => onThisWeeksList(q, m.x, m.d));
  return <><Top title="What you can make" back="/kitchen" /><p className="mt-2">Using {n} ingredient{n === 1 ? "" : "s"} from your kitchen.</p><Matches m={m} person={m.d.person} onList={onList} action={<ButtonLink href="/kitchen">Add ingredients</ButtonLink>} /><Seen kind="kitchen_match" /></>;
}
