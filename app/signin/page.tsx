import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentAccount, getDb } from "@/server/app";
import { SignInForm } from "./form";

export const metadata: Metadata = { title: "Sign in" };
/** A1 */
export default async function SignIn({ searchParams }: PageProps<"/signin">) {
  if (await currentAccount()) redirect("/");
  // Opening the database can take a few seconds the first time, so start while the person types.
  getDb().catch(() => { /* signing in will report it */ });
  const { next } = await searchParams;
  return (
    <main className="flex min-h-dvh flex-col px-4 py-12">
      <h1 className="text-heading font-semibold">Fickle</h1>
      <p className="mt-2 text-title">Your personal cooking companion</p>
      <p className="mt-1 text-muted">Find meals that fit your taste, kitchen and day.</p>
      <SignInForm next={typeof next === "string" ? next : ""} />
      <details className="mt-6"><summary className="min-h-11 py-2 underline underline-offset-4">Trouble signing in?</summary><p className="mt-1 text-muted">Message the person who gave you your username and password. They can give you a new one.</p></details>
    </main>
  );
}
