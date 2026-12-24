import type { Metadata } from "next";
import { signOutAction } from "@/actions/account";
import { me } from "@/server/app";
import { Top } from "@/ui/navigation";
import { Button, ButtonLink } from "@/ui/parts";
import { SettingsForm } from "@/ui/screens/settings";
import { CatchUp } from "@/ui/catch-up";

export const metadata: Metadata = { title: "Settings" };
/** M4 */
export default async function Settings() {
  const { d } = await me(), { servings, extraMeals } = d.person.tastes;
  return (
    <>
      <Top title="Settings" back="/profile" />
      <SettingsForm key={`${servings}${extraMeals.join()}`} servings={servings} extraMeals={extraMeals} />
      <CatchUp />
      <div className="mt-8 space-y-2 border-t border-line pt-6"><ButtonLink href="/profile/feedback" look="second" wide>Send feedback</ButtonLink><ButtonLink href="/profile/privacy" look="second" wide>Privacy and about</ButtonLink><form action={signOutAction}><Button type="submit" look="second" wide>Sign out</Button></form></div>
    </>
  );
}
