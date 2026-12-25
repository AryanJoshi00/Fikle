"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { act } from "../server/act.ts";
import { signIn, signOut, SESSION_DAYS } from "../server/accounts.ts";
import { getDb, isOnline, sessionCookie } from "../server/app.ts";
import { noteFailedChange } from "../server/note-trouble.ts";
import { searchAllergy } from "../domain/profile.ts";
import { isStep, nextStep } from "../domain/onboarding.ts";
import * as s from "../server/service.ts";

export interface SignInState { message?: string; username: string }

export async function signInAction(_: SignInState, form: FormData): Promise<SignInState> {
  const username = String(form.get("username") ?? "").slice(0, 100), password = String(form.get("password") ?? "");
  if (!username.trim() || !password) return { username, message: "Enter your username and password." };
  let result;
  try {
    // Hosting services set this header themselves. A local copy has no reliable address, so none is used.
    const network = isOnline() ? (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() : undefined;
    result = await signIn(await getDb(), username, password, network);
  } catch (e) {
    console.error("Sign-in failed:", e instanceof Error ? e.message : "unknown");
    await noteFailedChange(e);
    return { username, message: "We couldn’t sign you in just now. Please try again." };
  }
  if (!result.ok) return { username, message: result.reason === "slow_down" ? "Too many tries. Wait a few minutes, then try again." : "That username or password doesn’t match." };
  const jar = await cookies(), before = jar.get(sessionCookie())?.value;
  if (before) await signOut(await getDb(), before).catch(() => { /* it runs out by itself */ }); // never leave an unused session behind
  jar.set(sessionCookie(), result.token, { httpOnly: true, sameSite: "lax", secure: isOnline(), path: "/", maxAge: SESSION_DAYS * 86_400 });
  // Only ever return to a page of this app.
  const next = String(form.get("next") ?? "");
  redirect(/^\/(?![/\\])[\w\-./?=&%,+]*$/.test(next) ? next : "/");
}

export async function signOutAction(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(sessionCookie())?.value;
  if (token) await signOut(await getDb(), token);
  jar.delete({ name: sessionCookie(), path: "/", secure: isOnline() });
  redirect("/signin");
}

export async function agreeAction(): Promise<void> {
  const r = await act((x) => s.agree(x), { ready: "signed_in", refresh: false });
  redirect(r.ok ? "/start" : "signedOut" in r ? "/signin" : "/consent?problem=1");
}

/** Saves one onboarding answer and says where to go next. `input` left out means skipped. */
export async function answerAction(step: string, input?: unknown) {
  return act(async (x) => {
    if (!isStep(step)) throw new s.UserError("We can’t find that question.");
    const next = nextStep(await s.answerStep(x, step, input));
    return next === "review" ? "/start/review" : `/start/${next}`;
  }, { ready: "agreed" });
}
export async function finishAction() { return act((x) => s.finishOnboarding(x), { ready: "agreed" }); }

export async function findAllergyAction(text: string) {
  return act(async (x) => {
    const r = searchAllergy(String(text).slice(0, 60), x.catalogue.ingredients);
    const plain = (i: { id: string; name: string }) => ({ id: i.id, name: i.name });
    if (!r.recognised) return { message: r.message, allergens: [], foods: [], related: r.related.map(plain) };
    return "allergens" in r ? { message: "", allergens: [...r.allergens], foods: [], related: [] } : { message: "", allergens: [], foods: [plain(r.ingredient)], related: [] };
  }, { ready: "agreed", refresh: false });
}

export async function editProfileAction(step: string, input: unknown, confirmed: boolean) {
  return act((x) => { if (!isStep(step)) throw new s.UserError("We can’t find that question."); return s.editProfile(x, step, input, confirmed === true); });
}
export async function becomeJainAction(input: { exclusions: unknown }, confirmed: boolean) { return act((x) => s.editDietToJain(x, input?.exclusions, confirmed === true)); }
