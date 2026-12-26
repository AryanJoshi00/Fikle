import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isStep, SAFETY_STEPS, toDraft } from "@/domain/onboarding";
import { me } from "@/server/app";
import { QUESTION, questionLists } from "@/server/questions";
import { Top } from "@/ui/navigation";
import { EditQuestion, SafetyBadge } from "@/ui/questions";
import { CatchUp } from "@/ui/catch-up";

export async function generateMetadata({ params }: PageProps<"/profile/edit/[step]">): Promise<Metadata> {
  const { step } = await params;
  return { title: isStep(step) ? QUESTION[step].title : "Page not found" };
}
/** M2 */
export default async function Edit({ params }: PageProps<"/profile/edit/[step]">) {
  const { step } = await params;
  if (!isStep(step)) notFound();
  const { x, d } = await me(), q = QUESTION[step], lists = questionLists(x);
  return (
    <>
      <Top title={q.title} back="/profile" />
      {q.help && <p className="mt-4 text-muted">{q.help}</p>}
      <div className="mt-6 space-y-6">{SAFETY_STEPS.includes(step) && <SafetyBadge />}<EditQuestion key={step} step={step} draft={toDraft(d.person.safety, d.person.tastes)} lists={lists} foodNames={Object.fromEntries(d.person.tastes.favourites.map((id) => [id, x.catalogue.ingredients.get(id)?.name ?? id]))} /></div>
      <CatchUp />
    </>
  );
}
