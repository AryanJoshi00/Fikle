import type { Metadata } from "next";
import { summarise, toDraft } from "@/domain/onboarding";
import { me } from "@/server/app";
import { Top } from "@/ui/navigation";
import { LinkRow } from "@/ui/parts";
import { Summary } from "@/ui/summary";

export const metadata: Metadata = { title: "Profile" };
const LINKS = [["/profile/hidden", "Hidden recipes", "hide"], ["/profile/settings", "Settings", "settings"], ["/profile/feedback", "Send feedback", "chat"], ["/profile/privacy", "Privacy and about", "shield"]] as const;
/** M1 */
export default async function Profile() {
  const { x, d, account } = await me();
  return (
    <>
      <Top title={`${account.firstName}’s profile`} back="/" />
      <Summary parts={summarise(toDraft(d.person.safety, d.person.tastes), x.catalogue.ingredients)} href="/profile/edit" />
      <ul className="mt-6">{LINKS.map(([href, name, icon]) => <li key={href}><LinkRow href={href} icon={icon}>{name}</LinkRow></li>)}</ul>
    </>
  );
}
