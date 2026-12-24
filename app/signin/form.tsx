"use client";
import { useActionState, useState } from "react";
import { signInAction, type SignInState } from "@/actions/account";
import { NO_CONNECTION } from "@/ui/messages";
import { Button, Field, FieldError, input } from "@/ui/parts";

const start: SignInState = { username: "" };
export function SignInForm({ next }: { next: string }) {
  const [state, send, busy] = useActionState(async (was: SignInState, form: FormData): Promise<SignInState> => {
    try { return await signInAction(was, form); } catch (e) {
      if (typeof (e as { digest?: unknown }).digest === "string") throw e; // a redirect, not a problem
      return { username: String(form.get("username") ?? ""), message: NO_CONNECTION.replace("Your change wasn't saved.", "Check it and try again.") };
    }
  }, start);
  const [show, setShow] = useState(false);
  return (
    <form action={send} className="mt-8 space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field label="Username"><input className={input} name="username" defaultValue={state.username} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required aria-describedby="problem" /></Field>
      <Field label="Password"><input className={input} name="password" type={show ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" required aria-describedby="problem" /></Field>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-accent" checked={show} onChange={() => setShow(!show)} />Show password</label>
      <FieldError id="problem">{state.message}</FieldError>
      <Button type="submit" wide busy={busy}>Sign in</Button>
    </form>
  );
}
