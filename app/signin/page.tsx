import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentAccount, getDb, pilotContact } from "@/server/app";
import { Dabba } from "@/ui/parts";
import { SignInForm } from "./form";

export const metadata: Metadata = { title: "Sign in" };
/** A1 */
export default async function SignIn({ searchParams }: PageProps<"/signin">) {
  if (await currentAccount()) redirect("/");
  // Opening the database can take a few seconds the first time, so start while the person types.
  getDb().catch(() => { /* signing in will report it */ });
  const { next } = await searchParams;
  return (
    <main className="min-h-dvh px-5 pb-10">
      <div className="relative -mx-5 h-56 overflow-hidden rounded-b-sheet bg-haldi"><Dabba className="absolute bottom-6 left-1/2 w-96 -translate-x-1/2 animate-serve" /></div>
      <h1 className="mt-7 text-display font-semibold">Fickle</h1>
      <p className="mt-1 text-title">What should I cook?</p>
      <p className="mt-1 text-muted">Find meals that fit your taste, kitchen and day.</p>
      <SignInForm next={typeof next === "string" ? next : ""} />
      <details className="mt-6"><summary className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">Trouble signing in?</summary><p className="mt-1 text-muted">Message {pilotContact()} to get a new password.</p></details>
    </main>
  );
}
