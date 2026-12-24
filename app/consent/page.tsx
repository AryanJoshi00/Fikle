import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { agreeAction, signOutAction } from "@/actions/account";
import { hasAgreed, pilotContact, requireAccount } from "@/server/app";
import { ConsentText } from "@/ui/consent-text";
import { Button, Dabba, Notice } from "@/ui/parts";

export const metadata: Metadata = { title: "Before you start" };
/** A2. Declining signs out and stores nothing (CON-03). */
export default async function Consent({ searchParams }: PageProps<"/consent">) {
  const a = await requireAccount();
  if (hasAgreed(a)) redirect("/");
  return (
    <main className="px-5 pt-10 pb-8">
      <Dabba className="mb-4 w-20" /><h1 className="mb-5 text-display font-semibold">Before you start</h1>
      {(await searchParams)["problem"] && <Notice role="alert"><p>Something went wrong. Please try again.</p></Notice>}
      <ConsentText contact={pilotContact()} />
      <form action={agreeAction} className="mt-8"><Button type="submit" wide>I agree</Button></form>
      <form action={signOutAction} className="mt-2"><Button type="submit" look="quiet" wide>No thanks, sign me out</Button></form>
    </main>
  );
}
