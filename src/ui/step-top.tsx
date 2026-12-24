import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/actions/account";
import { Icon } from "./icons";
import { cx } from "./parts";

/** Questions about safety stand on green, questions about taste on haldi, so they never feel like the same kind (ONB-03). */
export function StepTop({ at, of, back, safety, title, children }: { at: number; of: number; back: string | undefined; safety: boolean; title: string; children?: ReactNode }) {
  const tone = safety ? "bg-leaf-soft" : "bg-haldi-soft";
  return (
    <>
      <div className={cx("sticky top-0 z-10 -mx-4 px-2 pt-2 pb-1", tone)}>
        <div className="flex items-center">
          {back ? <Link href={back} aria-label="Back" className="flex size-11 items-center justify-center"><Icon name="back" /></Link> : <span className="size-11" />}
          <p className="flex-1 text-center text-small font-semibold">Step {at} of {of}</p>
          <form action={signOutAction}><button type="submit" className="min-h-11 px-2 text-small underline underline-offset-4">Sign out</button></form>
        </div>
        <div className="px-2"><progress className="block h-1.5 w-full appearance-none overflow-hidden rounded-round bg-surface [&::-webkit-progress-bar]:bg-surface [&::-webkit-progress-value]:rounded-round [&::-webkit-progress-value]:bg-accent [&::-moz-progress-bar]:bg-accent" value={at} max={of} aria-label="Progress" /></div>
      </div>
      <header className={cx("-mx-4 rounded-b-sheet px-4 pt-5 pb-6", tone)}><h1 className="text-display font-semibold">{title}</h1>{children && <div className="mt-3 space-y-3">{children}</div>}</header>
    </>
  );
}
