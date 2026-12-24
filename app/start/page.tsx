import { redirect } from "next/navigation";
import { nextStep } from "@/domain/onboarding";
import { requireOnboarding } from "@/server/app";
import { asAccount } from "@/server/db";
import { loadDraft } from "@/server/store";

/** Continues where the person stopped (ONB-01). */
export default async function Start() {
  const { x } = await requireOnboarding();
  redirect(`/start/${nextStep(await asAccount(x.db, x.accountId, loadDraft))}`);
}
