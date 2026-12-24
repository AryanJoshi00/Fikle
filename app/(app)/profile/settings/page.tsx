import type { Metadata } from "next";
import { signOutAction } from "@/actions/account";
import { me } from "@/server/app";
import { Top } from "@/ui/navigation";
import { Button, LinkRow } from "@/ui/parts";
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
      <div className="mt-8 border-t border-line"><LinkRow href="/profile/feedback" icon="chat">Send feedback</LinkRow><LinkRow href="/profile/privacy" icon="shield">Privacy and about</LinkRow><form action={signOutAction} className="mt-6"><Button type="submit" look="second" icon="leave" wide>Sign out</Button></form></div>
    </>
  );
}
