import type { Metadata } from "next";
import Link from "next/link";
import { summarise, toDraft } from "@/domain/onboarding";
import { me } from "@/server/app";
import { Icon } from "@/ui/icons";
import { Top } from "@/ui/navigation";
import { Summary } from "@/ui/summary";

export const metadata: Metadata = { title: "Profile" };
const LINKS = [["/profile/hidden", "Hidden recipes"], ["/profile/settings", "Settings"], ["/profile/feedback", "Send feedback"], ["/profile/privacy", "Privacy and about"]] as const;
/** M1 */
export default async function Profile() {
  const { x, d, account } = await me();
  return (
    <>
      <Top title={`${account.firstName}’s profile`} back="/" />
      <Summary parts={summarise(toDraft(d.person.safety, d.person.tastes), x.catalogue.ingredients)} href="/profile/edit" />
      <ul className="mt-8">{LINKS.map(([href, name]) => <li key={href}><Link href={href} className="flex min-h-12 items-center justify-between border-b border-line py-2">{name}<Icon name="next" className="size-5" /></Link></li>)}</ul>
    </>
  );
}
