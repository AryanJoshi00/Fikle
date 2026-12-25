"use client";
import { useState, useSyncExternalStore } from "react";
import { feedbackAction, neverRecommendAction, resetLearningAction, settingsAction } from "@/actions/food";
import { useMessages, useRun } from "@/ui/messages";
import { lastScreen, screenName } from "@/ui/navigation";
import { Button, Choice, Choices, Field, FieldError, input, Row } from "@/ui/parts";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { Servings } from "@/ui/stepper";
import { APP_VERSION } from "@/version";

function ConfirmReset() {
  const close = useCloseSheet(), { run } = useMessages();
  return <div className="space-y-3"><p>This clears your ratings, hidden recipes, “Not now” choices and cooking history. It can’t be undone.</p><p className="text-muted">Your profile, kitchen, saved recipes, plan and recipe notes stay.</p><Button look="danger" wide onClick={() => close(() => void run(() => resetLearningAction(), { done: "Learning reset" }))}>Reset learning</Button><Button look="second" wide onClick={() => close()}>Cancel</Button></div>;
}
/** M4 */
export function SettingsForm({ servings, extraMeals }: { servings: number; extraMeals: string[] }) {
  const [go, busy] = useRun(), [n, setN] = useState(servings), [meals, setMeals] = useState(extraMeals), [ask, setAsk] = useState(false);
  const changed = n !== servings || meals.join() !== extraMeals.join();
  return (
    <div className="mt-4 space-y-8">
      <div className="rounded-card bg-soft py-2 pr-2 pl-4"><Servings label="Usually cooking for" value={n} onChange={setN} /></div>
      <Choices legend="Extra meals in your plan" hint="Breakfast, lunch and dinner always show.">{[["snack", "Snacks"], ["dessert", "Dessert"]].map(([v, l]) => <Choice key={v} type="checkbox" checked={meals.includes(v!)} onChange={() => setMeals(["snack", "dessert"].filter((x) => (x === v ? !meals.includes(x) : meals.includes(x))))}>{l}</Choice>)}</Choices>
      <Button wide disabled={!changed} busy={busy} onClick={() => void go(() => settingsAction({ servings: n, extraMeals: meals }), { done: "Settings saved" })}>Save settings</Button>
      <Button wide look="danger" aria-haspopup="dialog" onClick={() => setAsk(true)}>Reset learning</Button>
      <Sheet open={ask} onClose={() => setAsk(false)} title="Reset what Fickle learned?">{ask && <ConfirmReset />}</Sheet>
    </div>
  );
}
/** M3 */
export function HiddenList({ recipes }: { recipes: { id: string; name: string }[] }) {
  const { run } = useMessages();
  return <ul className="mt-4">{recipes.map((r) => <Row key={r.id}><span className="min-w-0 flex-1 py-3">{r.name}</span><Button look="quiet" aria-label={`Show again: ${r.name}`} onClick={() => void run(() => neverRecommendAction(r.id, false), { done: `${r.name} can be suggested again`, undo: () => neverRecommendAction(r.id, true) })}>Show again</Button></Row>)}</ul>;
}
/** M6 */
export function FeedbackForm() {
  const { say } = useMessages(), [go, busy] = useRun();
  const [type, setType] = useState("problem"), [message, setMessage] = useState(""), [score, setScore] = useState<number>(), [error, setError] = useState("");
  const screen = useSyncExternalStore(() => () => {}, lastScreen, () => "/");
  const send = async () => {
    const r = await go(() => feedbackAction({ type, message, screen, ...(score ? { score } : {}) }), { quiet: true });
    if (!r.ok) { setError(r.message); return; }
    setMessage(""); setScore(undefined); setError(""); say("Thank you. Your feedback was sent.");
  };
  return (
    <div className="mt-6 space-y-6">
      <Choices legend="What is it about?">{[["problem", "Problem"], ["idea", "Idea"], ["recipe_issue", "Recipe issue"], ["other", "Other"]].map(([v, l]) => <Choice key={v} type="radio" name="type" checked={type === v} onChange={() => setType(v!)}>{l}</Choice>)}</Choices>
      <Field label="Your message"><textarea className={input} rows={6} maxLength={4000} value={message} onChange={(e) => { setMessage(e.target.value); setError(""); }} /></Field>
      <Choices tight legend="How well do the suggestions suit you? (optional)" hint="1 is not at all, 5 is very well.">{[1, 2, 3, 4, 5].map((v) => <Choice key={v} type="radio" name="score" checked={score === v} onChange={() => setScore(v)}>{v}</Choice>)}</Choices>
      <p className="text-small text-muted">We’ll attach the last screen you were on ({screenName(screen)}) and the app version ({APP_VERSION}).</p>
      <FieldError>{error}</FieldError>
      <Button wide busy={busy} onClick={() => void send()}>Send feedback</Button>
    </div>
  );
}
