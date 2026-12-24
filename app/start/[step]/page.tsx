import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { isStep, nextStep, OPTIONAL_STEPS, SAFETY_STEPS, stepsFor } from "@/domain/onboarding";
import { requireOnboarding } from "@/server/app";
import { asAccount } from "@/server/db";
import { QUESTION, questionLists } from "@/server/questions";
import { loadDraft } from "@/server/store";
import { SafetyBadge, StartQuestion } from "@/ui/questions";
import { StepTop } from "@/ui/step-top";
import { CatchUp } from "@/ui/catch-up";

export async function generateMetadata({ params }: PageProps<"/start/[step]">): Promise<Metadata> {
  const { step } = await params;
  return { title: isStep(step) ? QUESTION[step].title : "Set up" };
}
/** O1 to O7 */
export default async function Question({ params }: PageProps<"/start/[step]">) {
  const { step } = await params;
  if (!isStep(step)) notFound();
  const { x } = await requireOnboarding();
  const draft = await asAccount(x.db, x.accountId, loadDraft);
  const steps = stepsFor(draft), at = steps.indexOf(step), next = nextStep(draft);
  // Questions can be revisited but not jumped ahead to.
  if (at < 0 || (next !== "review" && at > steps.indexOf(next))) redirect("/start");
  const q = QUESTION[step], safety = SAFETY_STEPS.includes(step), optional = OPTIONAL_STEPS.includes(step);
  return (
    <main className="px-4">
      <StepTop at={at + 1} of={steps.length + 1} back={at ? `/start/${steps[at - 1]}` : undefined} safety={safety} title={q.title}>
        {q.help && <p>{q.help}</p>}{safety ? <SafetyBadge plain /> : <p className="text-small">Optional. You can change this at any time.</p>}
      </StepTop>
      <div className="mt-6"><StartQuestion key={step} step={step} draft={draft} lists={questionLists(x)} optional={optional} /></div>
      <CatchUp />
    </main>
  );
}
