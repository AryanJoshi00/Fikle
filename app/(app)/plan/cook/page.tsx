import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { weekStart } from "@/domain/dates";
import { MEALS, type Meal } from "@/domain/vocabulary";
import { me } from "@/server/app";
import { cookView } from "@/server/cook-view";
import { mealToCook } from "@/server/service";
import { CookScreen } from "@/ui/screens/cook";

export const metadata: Metadata = { title: "Cook a meal" };
/** R7 for a whole planned meal (PLN-12). */
export default async function CookMealPage({ searchParams }: PageProps<"/plan/cook">) {
  const { date, meal } = await searchParams, m = await me();
  try { if (typeof date !== "string" || !MEALS.includes(meal as Meal)) throw new Error("Not a meal"); weekStart(date); } catch { redirect("/plan"); }
  // The same recipe twice in one meal is cooked once here, and the other stays in the plan.
  const dishes = [...new Map(mealToCook(m.x, m.d, date, meal as Meal).reverse().map((d) => [d.recipeId, d])).values()].reverse();
  return <CookScreen key={`${date} ${meal as string}`} dishes={dishes.flatMap((d) => cookView(d.recipeId, m, d.servings, d.id) ?? [])} back={`/plan?week=${date}#day-${date}`} />;
}
