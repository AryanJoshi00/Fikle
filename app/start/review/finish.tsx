"use client";
import { useRouter } from "next/navigation";
import { finishAction } from "@/actions/account";
import { useRun } from "@/ui/messages";
import { Button } from "@/ui/parts";

export function FinishButton() {
  const router = useRouter(), [go, busy] = useRun();
  return <div className="py-8"><Button wide busy={busy} onClick={async () => { if ((await go(() => finishAction())).ok) router.replace("/"); }}>Finish and see recipes</Button></div>;
}
