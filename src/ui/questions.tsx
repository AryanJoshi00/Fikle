"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { answerAction, becomeJainAction, editProfileAction, findAllergyAction } from "@/actions/account";
import type { Draft, Step } from "@/domain/onboarding";
import type { FoodRef } from "@/domain/profile";
import type { FoodOption } from "@/server/views";
import { Icon } from "./icons";
import { useMessages, useRun } from "./messages";
import { Button, ChipButton, Choice, Choices, Field, FieldError, input, Notice } from "./parts";
import { FoodPicker } from "./food-picker";
import { useReturnTo } from "./navigation";
import type { Result } from "./result";
import { Sheet, useCloseSheet } from "./sheet";
import { Servings } from "./stepper";

/** The onboarding questions O1 to O7. The profile uses the same ones for editing (SET-01). */
interface Option { value: string; label: string; hint?: string }
/** Fixed wording and lists, prepared on the server from the vocabulary. */
export interface QuestionLists {
  diets: Option[]; customGroups: Option[]; jainSuggested: Option[]; jainOptional: Option[]; allergens: Option[]; neverGroups: Option[];
  cuisines: { title: string; options: Option[] }[]; equipment: Option[]; difficulties: Option[]; styles: Option[]; spices: Option[]; nutrition: Option[]; foods: FoodOption[];
}
interface Props { draft: Draft; lists: QuestionLists; send: (input: unknown) => void; busy: boolean; button: string; skip?: ReactNode }

const flip = <T,>(xs: readonly T[], x: T): T[] => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
const isTrait = (r: FoodRef): r is Extract<FoodRef, { trait: unknown }> => "trait" in r;
const traitsIn = (xs: readonly FoodRef[]): string[] => xs.filter(isTrait).map((r) => r.trait);
const foodsIn = (xs: readonly FoodRef[]) => xs.flatMap((r) => (isTrait(r) ? [] : [r.ingredient]));
const toRefs = (traits: string[], foods: string[]) => [...traits.map((trait) => ({ trait })), ...foods.map((ingredient) => ({ ingredient }))];

function Chosen({ ids, foods, onRemove, label }: { ids: string[]; foods: FoodOption[]; onRemove: (id: string) => void; label: string }) {
  if (!ids.length) return null;
  return <ul aria-label={label} className="mt-3 flex flex-wrap gap-2">{ids.map((id) => { const n = foods.find((f) => f.id === id)?.name ?? id; return <li key={id}><ChipButton remove aria-label={`Remove ${n}`} onClick={() => onRemove(id)}>{n}</ChipButton></li>; })}</ul>;
}
const Send = ({ busy, button, skip, onClick }: Pick<Props, "busy" | "button" | "skip"> & { onClick: () => void }) => (
  <div className="sticky bottom-(--dock,env(safe-area-inset-bottom)) z-5 -mx-4 mt-8 flex flex-col gap-1 border-t border-line bg-surface px-4 py-3"><Button wide busy={busy} onClick={onClick}>{button}</Button>{skip}</div>
);

function Diet({ draft, lists, send, ...rest }: Props) {
  const [pattern, setPattern] = useState<string | undefined>(draft.diet?.pattern);
  const [exclude, setExclude] = useState<string[]>(draft.diet?.pattern === "custom" ? draft.diet.exclude : []);
  const [error, setError] = useState("");
  return (
    <>
      <Choices legend="Your diet" hideLegend stacked>{lists.diets.map((d) => <Choice key={d.value} card type="radio" name="diet" checked={pattern === d.value} onChange={() => { setPattern(d.value); setError(""); }} {...(d.hint ? { hint: d.hint } : {})}>{d.label}</Choice>)}</Choices>
      {pattern === "custom" && <div className="mt-6"><Choices legend="What do you leave out?">{lists.customGroups.map((g) => <Choice key={g.value} type="checkbox" checked={exclude.includes(g.value)} onChange={() => { setExclude(flip(exclude, g.value)); setError(""); }}>{g.label}</Choice>)}</Choices></div>}
      <FieldError>{error}</FieldError>
      <Send {...rest} onClick={() => (!pattern ? setError("Choose what you eat to continue.") : pattern === "custom" && !exclude.length ? setError("Choose at least one food to leave out.") : send(pattern === "custom" ? { pattern, exclude } : { pattern }))} />
    </>
  );
}

function Jain({ draft, lists, send, ...rest }: Props) {
  const start = draft.jain?.exclusions;
  const [traits, setTraits] = useState<string[]>(start ? traitsIn(start) : lists.jainSuggested.map((o) => o.value));
  const [foods, setFoods] = useState<string[]>(start ? foodsIn(start) : []);
  const box = (o: Option) => <Choice key={o.value} type="checkbox" checked={traits.includes(o.value)} onChange={() => setTraits(flip(traits, o.value))}>{o.label}</Choice>;
  return (
    <div className="space-y-8">
      <Choices legend="Suggested" hint="We ticked these for you to review. Untick anything you do eat.">{lists.jainSuggested.map(box)}</Choices>
      <Choices legend="Some people also avoid">{lists.jainOptional.map(box)}</Choices>
      <div><FoodPicker label="Add another food" foods={lists.foods} chosen={foods} onPick={(f) => setFoods([...foods, f.id])} /><Chosen label="Added foods" ids={foods} foods={lists.foods} onRemove={(id) => setFoods(flip(foods, id))} /></div>
      <Send {...rest} button={rest.button === "Continue" ? "Confirm my exclusions" : rest.button} onClick={() => send({ exclusions: toRefs(traits, foods) })} />
    </div>
  );
}

function Allergies({ draft, lists, send, ...rest }: Props) {
  const was = draft.allergies;
  const [none, setNone] = useState(was?.answer === "none");
  const [allergens, setAllergens] = useState<string[]>(was?.answer === "some" ? was.allergens : []);
  const [foods, setFoods] = useState<string[]>(was?.answer === "some" ? was.ingredients : []);
  const [text, setText] = useState(""), [found, setFound] = useState<{ message: string; related: { id: string; name: string }[] } | null>(null);
  const [error, setError] = useState(""), [said, setSaid] = useState("");
  const [go, looking] = useRun();
  const clear = () => { setNone(false); setError(""); };
  const look = async () => {
    if (!text.trim()) return;
    const r = await go(() => findAllergyAction(text), { quiet: true });
    if (!r.ok) { if (r.message) setError(r.message); return; }
    const v = r.value;
    if (v.message) { setFound(v); setSaid(""); return; }
    clear(); setFound(null); setText("");
    setAllergens((a) => [...new Set([...a, ...v.allergens])]); setFoods((f) => [...new Set([...f, ...v.foods.map((x) => x.id)])]);
    setSaid(`Added: ${[...v.allergens.map((a) => lists.allergens.find((o) => o.value === a)?.label ?? a), ...v.foods.map((x) => x.name)].join(", ")}`);
  };
  const submit = () => {
    // Never let someone leave thinking a typed allergy was recorded (PRO-02).
    if (text.trim()) { setError(`“${text.trim()}” hasn’t been added. Check it first, or clear the box.`); return; }
    if (none) send({ answer: "none" });
    else if (allergens.length || foods.length) send({ answer: "some", allergens, ingredients: foods });
    else setError("Choose at least one allergy, or “No allergies”.");
  };
  return (
    <div className="space-y-6">
      <Choice card type="checkbox" checked={none} onChange={() => { setNone(!none); setAllergens([]); setFoods([]); setError(""); }}>No allergies</Choice>
      <Choices legend="Allergic to">{lists.allergens.map((a) => <Choice key={a.value} type="checkbox" checked={allergens.includes(a.value)} onChange={() => { clear(); setAllergens(flip(allergens, a.value)); }}>{a.label}</Choice>)}</Choices>
      <div>
        <Field label="Something else"><span className="flex gap-2"><input className={input} value={text} maxLength={60} autoComplete="off" autoCapitalize="none" placeholder="For example, kiwi" onChange={(e) => { setText(e.target.value); setFound(null); setError(""); setSaid(""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void look(); } }} />
          <Button look="second" busy={looking} onClick={() => void look()}>Check</Button></span></Field>
        <div role="status">{said && <p className="mt-2">{said}</p>}{found && <p className="mt-2 font-semibold">{found.message}</p>}</div>
        {found?.related.length ? <div className="mt-2 flex flex-wrap gap-2">{found.related.map((f) => <Choice key={f.id} type="checkbox" checked={foods.includes(f.id)} onChange={() => { clear(); setFoods(flip(foods, f.id)); setText(""); }}>{f.name}</Choice>)}</div> : null}
        <Chosen label="Other allergies" ids={foods} foods={lists.foods} onRemove={(id) => setFoods(flip(foods, id))} />
      </div>
      <FieldError>{error}</FieldError>
      <Send {...rest} onClick={submit} />
    </div>
  );
}

function Never({ draft, lists, send, ...rest }: Props) {
  const [traits, setTraits] = useState<string[]>(traitsIn(draft.never ?? [])), [foods, setFoods] = useState<string[]>(foodsIn(draft.never ?? []));
  return (
    <div className="space-y-6">
      <Choices legend="Common choices">{lists.neverGroups.map((g) => <Choice key={g.value} type="checkbox" checked={traits.includes(g.value)} onChange={() => setTraits(flip(traits, g.value))}>{g.label}</Choice>)}</Choices>
      <div><FoodPicker label="Add another food" foods={lists.foods} chosen={foods} onPick={(f) => setFoods([...foods, f.id])} /><Chosen label="Foods you never eat" ids={foods} foods={lists.foods} onRemove={(id) => setFoods(flip(foods, id))} /></div>
      <Send {...rest} onClick={() => send(toRefs(traits, foods))} />
    </div>
  );
}

function Tastes({ draft, lists, send, ...rest }: Props) {
  const [likes, setLikes] = useState<string[]>(draft.tastes?.favourites ?? []);
  const [dislikes, setDislikes] = useState<{ id: string; never: boolean }[]>((draft.tastes?.showLess ?? []).map((id) => ({ id, never: false })));
  const [cuisines, setCuisines] = useState<Record<string, string>>(draft.tastes?.cuisines ?? {});
  const less = dislikes.map((d) => d.id);
  return (
    <div className="space-y-8">
      <div><FoodPicker label="Favourite ingredients" foods={lists.foods} chosen={likes} onPick={(f) => { setLikes([...likes, f.id]); setDislikes(dislikes.filter((d) => d.id !== f.id)); }} /><Chosen label="Favourites" ids={likes} foods={lists.foods} onRemove={(id) => setLikes(flip(likes, id))} /></div>
      <div>
        <FoodPicker label="Ingredients you dislike" foods={lists.foods} chosen={less} onPick={(f) => { setDislikes([...dislikes, { id: f.id, never: false }]); setLikes(likes.filter((x) => x !== f.id)); }} />
        <ul className="mt-3 space-y-3">{dislikes.map((d) => { const n = lists.foods.find((f) => f.id === d.id)?.name ?? d.id; return (
          <li key={d.id} className="rounded-card bg-soft p-4">
            <Choices legend={n}>
              <Choice type="radio" name={`less-${d.id}`} checked={!d.never} onChange={() => setDislikes(dislikes.map((x) => (x.id === d.id ? { ...x, never: false } : x)))}>Show less</Choice>
              <Choice type="radio" name={`less-${d.id}`} checked={d.never} onChange={() => setDislikes(dislikes.map((x) => (x.id === d.id ? { ...x, never: true } : x)))}>Never show</Choice>
              <Button look="quiet" aria-label={`Remove ${n}`} onClick={() => setDislikes(dislikes.filter((x) => x.id !== d.id))}>Remove</Button>
            </Choices>
          </li>); })}</ul>
      </div>
      {lists.cuisines.map((g) => (
        <fieldset key={g.title} className="min-w-0"><legend className="text-title font-semibold">{g.title}</legend>
          <div className="mt-2 divide-y divide-line">{g.options.map((o) => (
            <label key={o.value} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{o.label}</span>
              <select className={`${input} w-auto! max-w-full`} value={cuisines[o.value] ?? ""} onChange={(e) => { const next = { ...cuisines }; if (e.target.value) next[o.value] = e.target.value; else delete next[o.value]; setCuisines(next); }}>
                <option value="">Not set</option><option value="like">Like</option><option value="explore">Want to explore</option><option value="show_less">Show less</option><option value="hide">Hide</option>
              </select></label>))}</div></fieldset>))}
      <Send {...rest} onClick={() => send({ favourites: likes, showLess: dislikes.filter((d) => !d.never).map((d) => d.id), neverShow: dislikes.filter((d) => d.never).map((d) => d.id), cuisines })} />
    </div>
  );
}

function Cooking({ draft, lists, send, ...rest }: Props) {
  const c = draft.cooking;
  const [equipment, setEquipment] = useState<string[]>(c?.equipment ?? []);
  const [difficulty, setDifficulty] = useState(c?.difficulty ?? ""), [style, setStyle] = useState(c?.style ?? ""), [spice, setSpice] = useState(c?.spice ?? ""), [servings, setServings] = useState(c?.servings ?? 2);
  const radios = (legend: string, name: string, options: Option[], value: string, set: (v: never) => void) => (
    <Choices legend={legend}>{[...options, { value: "", label: "No preference" }].map((o) => <Choice key={o.value} type="radio" name={name} checked={value === o.value} onChange={() => set(o.value as never)}>{o.label}</Choice>)}</Choices>
  );
  return (
    <div className="space-y-8">
      <Choices legend="What do you cook with?" hint="If you choose nothing, we assume a stove and basic pans.">{lists.equipment.map((e) => <Choice key={e.value} type="checkbox" checked={equipment.includes(e.value)} onChange={() => setEquipment(flip(equipment, e.value))}>{e.label}</Choice>)}</Choices>
      {radios("How much of a challenge?", "difficulty", lists.difficulties, difficulty, setDifficulty)}
      {radios("How spicy do you like it?", "spice", lists.spices, spice, setSpice)}
      {radios("What kind of cooking?", "style", lists.styles, style, setStyle)}
      <div className="rounded-card bg-soft py-2 pr-2 pl-4"><Servings label="Usually cooking for" value={servings} onChange={setServings} /></div>
      <Send {...rest} onClick={() => send({ equipment: equipment.length ? equipment : null, difficulty: difficulty || null, style: style || null, spice: spice || null, servings })} />
    </div>
  );
}

function Nutrition({ draft, lists, send, ...rest }: Props) {
  const [tag, setTag] = useState<string>(draft.nutrition?.tag ?? "");
  return (
    <>
      <Choices legend="Nutrition preference" hideLegend stacked>{[...lists.nutrition, { value: "", label: "No preference" }].map((o) => <Choice key={o.value} card type="radio" name="nutrition" checked={tag === o.value} onChange={() => setTag(o.value)} {...("hint" in o && o.hint ? { hint: o.hint } : {})}>{o.label}</Choice>)}</Choices>
      <Send {...rest} onClick={() => send({ tag: tag || null })} />
    </>
  );
}

const FORMS: Record<Step, (p: Props) => ReactNode> = { diet: Diet, jain: Jain, allergies: Allergies, never: Never, tastes: Tastes, cooking: Cooking, nutrition: Nutrition };

/** During onboarding. Each answer is saved before moving on (ONB-01). */
export function StartQuestion({ step, draft, lists, optional }: { step: Step; draft: Draft; lists: QuestionLists; optional: boolean }) {
  const router = useRouter(), [go, busy] = useRun(), Form = FORMS[step];
  const send = async (answer?: unknown) => { const r = await go(() => (answer === undefined ? answerAction(step) : answerAction(step, answer))); if (r.ok) router.push(r.value); };
  return <Form draft={draft} lists={lists} busy={busy} button="Continue" send={(a) => void send(a)} {...(optional ? { skip: <Button look="quiet" wide busy={busy} onClick={() => void send()}>Skip</Button> } : {})} />;
}

function Confirm({ message, onYes }: { message: string; onYes: () => void }) {
  const close = useCloseSheet();
  return <div className="space-y-4"><p>{message}</p><p className="text-muted">The change applies everywhere straight away.</p><Button wide onClick={() => close(onYes)}>Save change</Button><Button wide look="second" onClick={() => close()}>Cancel</Button></div>;
}
/** M2 and M5. A safety change says what it affects and waits for a yes (SET-02). */
export function EditQuestion({ step, draft, lists, foodNames }: { step: Step; draft: Draft; lists: QuestionLists; foodNames: Record<string, string> }) {
  const router = useRouter(), goBack = useReturnTo(), { say } = useMessages(), [go, busy] = useRun(), Form = FORMS[step];
  const [ask, setAsk] = useState<string | null>(null);
  const latest = useRef<unknown>(undefined);
  const becoming = step === "jain" && draft.diet?.pattern !== "jain";
  const save = async (answer: unknown, sure: boolean) => {
    latest.current = answer;
    if (step === "diet" && (answer as { pattern: string }).pattern === "jain") { router.replace("/profile/edit/jain"); return; } // the list is chosen first, then both are saved
    const r: Result<{ saved: true; clashes: string[]; affected: number } | { saved: false; confirm: string }> = await go(() => (becoming ? becomeJainAction(answer as { exclusions: unknown }, sure) : editProfileAction(step, answer, sure)));
    if (!r.ok) return;
    if (!r.value.saved) { setAsk(r.value.confirm); return; }
    const gone = r.value.clashes.map((c) => foodNames[c] ?? c);
    say(gone.length ? `Saved. ${gone.join(", ")} left your favourites, because your profile excludes ${gone.length > 1 ? "them" : "it"}.` : "Saved");
    goBack("/profile", "/profile");
  };
  return (
    <>
      <Form draft={draft} lists={lists} busy={busy} button="Save" send={(a) => void save(a, false)} />
      <Sheet open={ask !== null} onClose={() => setAsk(null)} title="Save this change?">{ask !== null && <Confirm message={ask} onYes={() => void save(latest.current, true)} />}</Sheet>
    </>
  );
}
const hides = <p><strong>This decides what we hide.</strong> Recipes that don’t match your answer won’t be suggested.</p>;
export const SafetyBadge = ({ plain = false }: { plain?: boolean }) => (plain ? <div className="flex gap-2 text-small"><Icon name="shield" className="size-5 text-leaf" />{hides}</div> : <Notice icon="shield">{hides}</Notice>);
