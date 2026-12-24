import type { Catalogue, Rating } from "../domain/person.ts";
import { readSafetyProfile } from "../domain/profile.ts";
import { assess } from "../domain/safety.ts";
import type { Db } from "./db.ts";
import type { EventKind } from "./store.ts";

/** Pilot results for the owner (PRD 13.3 and 15.4). Used by scripts/pilot.ts only. Nothing in the app calls this. */
export interface PilotEvent { kind: EventKind; recipe: string | null; entry: string | null; at: number }
export interface PilotPerson {
  username: string; firstName: string; onboarded: boolean; safety: unknown; profileAt: number; events: PilotEvent[];
  feedback: { type: string; message: string; score: number | null; screen: string; version: string; at: number }[];
  ratings: { recipe: string; rating: Rating | null; reason: string | null; never: boolean; notNow: string | null }[];
}
const MS = (c: string) => `(extract(epoch from ${c}) * 1000)::float8`;

export const pilotPeople = (db: Db): Promise<PilotPerson[]> => db.tx((q) => q<PilotPerson>(`select a.username, a.first_name as "firstName", a.onboarded_at is not null as onboarded, p.safety, ${MS("p.updated_at")} as "profileAt",
  (select coalesce(json_agg(json_build_object('kind', kind, 'recipe', recipe_id, 'entry', plan_entry, 'at', ${MS("at")}) order by at), '[]') from fickle.events where account_id = a.id) as events,
  (select coalesce(json_agg(json_build_object('type', type, 'message', message, 'score', score, 'screen', screen, 'version', app_version, 'at', ${MS("at")}) order by at), '[]') from fickle.tester_feedback where account_id = a.id) as feedback,
  (select coalesce(json_agg(json_build_object('recipe', recipe_id, 'rating', rating, 'reason', rating_reason, 'never', never_recommend, 'notNow', not_now_reason)), '[]') from fickle.recipe_feedback where account_id = a.id) as ratings
  from fickle.accounts a join fickle.profiles p on p.account_id = a.id where a.role = 'tester' order by a.created_at, a.username`));

const HALF_HOUR = 1_800_000, DAY = 86_400_000;
export const ENOUGH_RECIPES = 12; // CNT-01
const day = (t: number) => new Date(t + 5.5 * 3_600_000).toISOString().slice(0, 10); // days as in India

/** Something came of looking at "What you can make" if a recipe was saved, planned or cooked within half an hour. */
const kitchenLed = (es: PilotEvent[]) => es.some((k) => k.kind === "kitchen_match" && es.some((e) => ["saved", "planned", "cooked"].includes(e.kind) && e.at >= k.at && e.at - k.at <= HALF_HOUR));
/** Planned 3 or more dishes, and used the plan again on a later day. */
function cameBackToPlan(es: PilotEvent[]): boolean {
  const planned = es.filter((e) => e.kind === "planned"), first = planned[0];
  return planned.length >= 3 && es.some((e) => (e.kind === "planned" || e.kind === "shopping_opened" || (e.kind === "cooked" && e.entry)) && day(e.at) > day(first!.at));
}

export interface Target { question: string; done: number; target: number; of: number; met: boolean; how: string }
export function pilotResults(people: PilotPerson[], c: Catalogue, now: number) {
  const known = new Map(c.recipes.map((r) => [r.id, r]));
  const each = people.map((p) => {
    const safety = p.onboarded ? readSafetyProfile(p.safety, c.ingredients) : undefined;
    const blocked = new Set(safety ? c.recipes.filter((r) => assess(r, safety, c.ingredients).status === "blocked").map((r) => r.id) : []);
    const count = (k: EventKind) => p.events.filter((e) => e.kind === k).length;
    return {
      username: p.username, firstName: p.firstName, onboarded: p.onboarded, eligible: safety ? c.recipes.length - blocked.size : null,
      activeDays: new Set(p.events.map((e) => day(e.at))).size, lastSeen: p.events.at(-1)?.at ?? null, quiet: p.onboarded && now - (p.events.at(-1)?.at ?? 0) > 7 * DAY,
      saved: count("saved"), planned: count("planned"), cooked: count("cooked"), kitchen: count("kitchen_match"), emptySearches: count("search_empty"),
      kitchenLed: kitchenLed(p.events), cameBack: cameBackToPlan(p.events), score: p.feedback.filter((f) => f.score !== null).at(-1)?.score ?? null,
      /** Shown or opened since the profile last changed, although the profile rules it out. Must always be empty. */
      conflicts: [...new Set(p.events.filter((e) => ["shown", "opened"].includes(e.kind) && e.recipe && blocked.has(e.recipe) && e.at > p.profileAt).map((e) => e.recipe!))],
    };
  });
  const goal = (question: string, test: (e: (typeof each)[number]) => boolean, target: number, how: string): Target => { const done = each.filter(test).length; return { question, done, target, of: people.length, met: done >= target, how }; };
  const targets: Target[] = [
    goal("Can people set it up?", (e) => e.onboarded, 9, "Finished onboarding. Whether they needed help comes from watching them."),
    goal("Does it lead to cooking?", (e) => e.cooked > 0, 8, "Marked at least one recipe as cooked."),
    goal("Is kitchen matching useful?", (e) => e.kitchenLed, 7, "Saved, planned or cooked a recipe within 30 minutes of opening What you can make."),
    goal("Is planning useful?", (e) => e.cameBack, 6, "Planned 3 or more dishes and used the plan or shopping list again on a later day."),
    goal("Are suggestions relevant?", (e) => (e.score ?? 0) >= 4, 7, "Their latest score in Send feedback was 4 or 5. Ask everyone to leave one."),
  ];
  const conflicts = each.flatMap((e) => e.conflicts.map((id) => ({ username: e.username, recipe: known.get(id)?.name ?? id })));
  const all = people.flatMap((p) => p.events), ratings = people.flatMap((p) => p.ratings);
  const recipes = c.recipes.map((r) => {
    const n = (k: EventKind) => all.filter((e) => e.kind === k && e.recipe === r.id).length, mine = ratings.filter((x) => x.recipe === r.id);
    const tally = (xs: (string | null)[]) => Object.entries(xs.reduce<Record<string, number>>((t, x) => (x ? { ...t, [x]: (t[x] ?? 0) + 1 } : t), {})).sort((a, b) => b[1] - a[1]);
    return { id: r.id, name: r.name, shown: n("shown"), opened: n("opened"), saved: n("saved"), planned: n("planned"), cooked: n("cooked"), ratings: tally(mine.map((x) => x.rating)), reasons: tally([...mine.map((x) => x.reason), ...mine.map((x) => x.notNow)]), never: mine.filter((x) => x.never).length };
  }).sort((a, b) => b.cooked - a.cooked || b.opened - a.opened || a.name.localeCompare(b.name, "en"));
  return {
    targets, conflicts, each, recipes, tooFew: each.filter((e) => e.eligible !== null && e.eligible < ENOUGH_RECIPES),
    feedback: people.flatMap((p) => p.feedback.map((f) => ({ ...f, username: p.username }))).sort((a, b) => b.at - a.at),
  };
}
export type PilotResults = ReturnType<typeof pilotResults>;
