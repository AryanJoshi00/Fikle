import type { ReactNode } from "react";
import { me } from "@/server/app";
import { planDays } from "@/server/views";
import { AppInfoProvider, TabBar } from "@/ui/navigation";

/** Every screen after onboarding: the tabs, and the few details many pop-ups need. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { x, d, account } = await me();
  const meals = ["breakfast", "lunch", "dinner", ...d.person.tastes.extraMeals].map((value) => ({ value, label: value[0]!.toUpperCase() + value.slice(1) }));
  return (
    <AppInfoProvider value={{ days: planDays(x.clock.day), meals, servings: d.person.tastes.servings, today: x.clock.day, initial: [...account.firstName][0]?.toUpperCase() ?? "" }}>
      {/* --dock is where the tabs begin, so bars that stick to the bottom sit just above them. */}
      <main className="px-4 pb-[calc(var(--dock)+2rem)] [--dock:calc(var(--tabs-height)+env(safe-area-inset-bottom))]">{children}</main>
      <TabBar />
    </AppInfoProvider>
  );
}
