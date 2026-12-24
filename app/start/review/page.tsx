import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { finish, nextStep, stepsFor, summarise } from "@/domain/onboarding";
import { requireOnboarding } from "@/server/app";
import { asAccount } from "@/server/db";
import { loadDraft } from "@/server/store";
import { Notice } from "@/ui/parts";
import { StepTop } from "@/ui/step-top";
import { Summary } from "@/ui/summary";
import { FinishButton } from "./finish";

export const metadata: Metadata = { title: "Review your profile" };
/** O8 */
export default async function Review() {
  const { x } = await requireOnboarding();
  const draft = await asAccount(x.db, x.accountId, loadDraft);
  if (nextStep(draft) !== "review") redirect("/start");
  const list = x.catalogue.ingredients, steps = stepsFor(draft);
  const clashes = finish(draft, list).clashes.map((id) => list.get(id)!.name);
  return (
    <main className="px-4">
      <StepTop at={steps.length + 1} of={steps.length + 1} back={`/start/${steps.at(-1)}`} />
      <h1 className="mt-6 text-heading font-semibold">Review your profile</h1>
      <p className="mt-2 text-muted">Check your safety answers carefully. You can change everything later.</p>
      {clashes.length > 0 && <div className="mt-4"><Notice><p>{clashes.join(", ")} won’t be a favourite, because your profile excludes {clashes.length > 1 ? "them" : "it"}.</p></Notice></div>}
      <Summary parts={summarise(draft, list)} href="/start" />
      <FinishButton />
    </main>
  );
}
