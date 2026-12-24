"use client";
import { restoreSavedAction, saveRecipeAction, unsaveRecipeAction } from "@/actions/food";
import { useRun } from "@/ui/messages";
import { Button } from "@/ui/parts";

export function RemoveSaved({ id, name, look = "second" }: { id: string; name: string; look?: "second" | "quiet" }) {
  const [go, busy] = useRun();
  return <Button look={look} wide={look === "second"} busy={busy} aria-label={`Remove ${name} from Cookbook`} onClick={() => void go(() => unsaveRecipeAction(id), { done: `${name} removed from Cookbook`, undo: (at) => (at ? restoreSavedAction(id, at) : saveRecipeAction(id)) })}>{look === "second" ? "Remove from Cookbook" : "Remove"}</Button>;
}
