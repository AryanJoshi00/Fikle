import Link from "next/link";
import { signOutAction } from "@/actions/account";
import { Icon } from "./icons";

export function StepTop({ at, of, back }: { at: number; of: number; back: string | undefined }) {
  return (
    <div className="sticky top-0 z-10 -mx-4 bg-surface px-2 pt-2">
      <div className="flex min-h-11 items-center">
        {back ? <Link href={back} aria-label="Back" className="flex size-11 items-center justify-center"><Icon name="back" /></Link> : <span className="size-11" />}
        <p className="flex-1 text-center text-small">Step {at} of {of}</p>
        <form action={signOutAction}><button type="submit" className="min-h-11 px-2 text-small underline underline-offset-4">Sign out</button></form>
      </div>
      <progress className="h-1 w-full appearance-none [&::-webkit-progress-bar]:bg-soft [&::-webkit-progress-value]:bg-accent [&::-moz-progress-bar]:bg-accent" value={at} max={of} aria-label="Progress" />
    </div>
  );
}
