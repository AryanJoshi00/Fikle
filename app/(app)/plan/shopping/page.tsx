import type { Metadata } from "next";
import { addDays, weekStart } from "@/domain/dates";
import { WEEKS_EITHER_SIDE } from "@/domain/plan";
import { copyText, type ShoppingItem } from "@/domain/shopping";
import { me } from "@/server/app";
import { asAccount } from "@/server/db";
import { shoppingList, shoppingWeek } from "@/server/service";
import { nameOf, weekText } from "@/server/views";
import { Seen, Top } from "@/ui/navigation";
import { ButtonLink, Empty, WeekNav } from "@/ui/parts";
import { ShoppingScreen, type Line } from "@/ui/screens/shopping";
import { CatchUp } from "@/ui/catch-up";

export const metadata: Metadata = { title: "Shopping list" };
/** P4 */
export default async function Shopping({ searchParams }: PageProps<"/plan/shopping">) {
  const m = await me(), { x, d } = m, asked = (await searchParams)["week"];
  const week = shoppingWeek(x, typeof asked === "string" ? asked : undefined), now = weekStart(x.clock.day);
  const { list, state } = await asAccount(x.db, x.accountId, (q) => shoppingList(q, x, d, week));
  const line = (i: ShoppingItem): Line => ({
    id: i.ingredient, name: i.name, text: i.text, ticked: i.ticked, optional: i.optional, changed: i.amountChanged, from: i.recipes, ...(i.note ? { note: i.note } : {}),
    added: week === now && state.extras.some((e) => e.ingredient === i.ingredient),
  });
  const empty = !list.main.length && !list.pleaseCheck.length && !list.makeSureYouHave.length && !list.covered.length;
  return (
    <>
      <Top title="Shopping list" back="/plan" />
      <WeekNav title={weekText(week)} {...(week > now ? { previous: `/plan/shopping?week=${addDays(week, -7)}` } : {})} {...(week < addDays(now, 7 * WEEKS_EITHER_SIDE) ? { next: `/plan/shopping?week=${addDays(week, 7)}` } : {})}>{week === now ? "From today to Sunday" : "Everything planned that week"}</WeekNav>
      {empty && <Empty title="Nothing to buy yet" action={<ButtonLink href={`/plan?week=${week}`}>Go to the plan</ButtonLink>}>Plan some meals and their ingredients will appear here.</Empty>}
      <ShoppingScreen key={week} list={{
        week, main: list.main.map((g) => ({ category: g.category, items: g.items.map(line) })), check: list.pleaseCheck.map(line), basics: list.makeSureYouHave.map(line),
        covered: list.covered.map((id) => nameOf(m, id).toLowerCase()), own: list.own.map(({ id, name, amount, ticked }) => ({ id, name, ticked, ...(amount ? { amount } : {}) })), text: copyText(list),
      }} />
      <CatchUp />
      <Seen kind="shopping_opened" />
    </>
  );
}
