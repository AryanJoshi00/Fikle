import { weekStart } from "../domain/dates.ts";
import type { DayOrder } from "../domain/home.ts";
import { kitchenSchema } from "../domain/kitchen.ts";
import { draftSchema, type Draft } from "../domain/onboarding.ts";
import { newActivity, tastesSchema, type Activity, type Catalogue, type Kitchen, type NotNowReason, type Person, type Rating } from "../domain/person.ts";
import type { Plan, PlannedDish } from "../domain/plan.ts";
import { readSafetyProfile } from "../domain/profile.ts";
import { emptyShopping, shoppingStateSchema, type ShoppingState } from "../domain/shopping.ts";
import type { Query } from "./db.ts";

/** Reading and writing one person's records. Always called through asAccount, so rows are already limited to them. */

export interface Loaded { person: Person; plan: Plan; staplesSeen: boolean; homeOrder: DayOrder | undefined;
  /** False until this person has seen whole spices on the staples list (KIT-05). */ spicesSeen: boolean;
  /** Their own notes, by recipe (RCP-12). */ recipeNotes: Record<string, string>;
  /** What "start ahead" reminders were ticked off for, from `startedKey` (HOM-11). */ started: ReadonlySet<string> }

interface Row {
  safety: unknown; tastes: unknown; home_order: DayOrder | null; items: unknown; staples: unknown; notes: unknown; staples_seen: boolean; spices_seen: boolean;
  recipe_notes: Record<string, string>; started: string[];
  saved: string[]; cooked: { r: string; at: number }[]; plan: PlannedDish[];
  feedback: { r: string; rating: Rating | null; reason: string | null; never: boolean; notNow: number | null; why: string | null; shown: number | null }[];
}
const MS = (column: string) => `(extract(epoch from ${column}) * 1000)::float8`;
const LOAD = `select p.safety, p.tastes, p.home_order, k.items, k.staples, k.notes, k.staples_seen, k.spices_seen,
  (select coalesce(json_agg(recipe_id order by saved_at desc, recipe_id), '[]') from fickle.saved_recipes where account_id = p.account_id) as saved,
  (select coalesce(json_agg(json_build_object('r', recipe_id, 'at', at)), '[]') from
    (select recipe_id, max(${MS("at")}) as at from fickle.events where account_id = p.account_id and kind = 'cooked' group by recipe_id) c) as cooked,
  (select coalesce(json_agg(json_build_object('id', id, 'date', date::text, 'meal', meal, 'recipeId', recipe_id, 'servings', servings, 'cooked', cooked, 'flexible', flexible) order by position), '[]')
    from fickle.plan_entries where account_id = p.account_id) as plan,
  (select coalesce(json_agg(started_for), '[]') from fickle.plan_entries where account_id = p.account_id and started_for is not null) as started,
  (select coalesce(json_object_agg(recipe_id, note), '{}') from fickle.recipe_notes where account_id = p.account_id) as recipe_notes,
  (select coalesce(json_agg(json_build_object('r', recipe_id, 'rating', rating, 'reason', rating_reason, 'never', never_recommend, 'notNow', ${MS("not_now_at")}, 'why', not_now_reason, 'shown', ${MS("last_shown_at")})), '[]')
    from fickle.recipe_feedback where account_id = p.account_id) as feedback
  from fickle.profiles p join fickle.kitchens k using (account_id) where p.account_id = fickle.me()`;

/** Everything the logic needs, in one trip. Throws if the profile is damaged, so nothing is ever shown unfiltered (SAF-06). */
export async function load(q: Query, c: Catalogue): Promise<Loaded> {
  const [row] = await q<Row>(LOAD);
  if (!row) throw new Error("This account has no profile record");
  const activity: Activity = { ...newActivity(), saved: row.saved, planned: [...new Set(row.plan.map((d) => d.recipeId))] };
  for (const x of row.cooked) activity.cooked[x.r] = x.at;
  for (const f of row.feedback) {
    if (f.rating) activity.ratings[f.r] = f.rating;
    if (f.rating && f.reason === "too_spicy") activity.tooSpicy.push(f.r);
    if (f.never) activity.neverRecommend.push(f.r);
    if (f.notNow !== null) activity.notNow[f.r] = f.notNow;
    if (f.notNow !== null && f.why) (activity.notNowReason ??= {})[f.r] = f.why as NotNowReason; // a reason from before is simply unknown, and rests as usual
    if (f.shown !== null) activity.lastShown[f.r] = f.shown;
  }
  return {
    person: {
      safety: readSafetyProfile(row.safety, c.ingredients), tastes: tastesSchema.parse(row.tastes),
      kitchen: kitchenSchema.parse({ items: row.items, staples: row.staples, notes: row.notes }) as Kitchen, activity,
    },
    plan: row.plan.map(({ flexible, ...d }) => (flexible ? { ...d, flexible } : d)), staplesSeen: row.staples_seen, homeOrder: row.home_order ?? undefined, spicesSeen: row.spices_seen, recipeNotes: row.recipe_notes, started: new Set(row.started),
  };
}

/** Makes changes to one account happen one after another, so two quick taps cannot overwrite each other. */
export const lock = (q: Query) => q("select 1 from fickle.profiles where account_id = fickle.me() for update");

export async function loadDraft(q: Query): Promise<Draft> {
  const [row] = await q<{ draft: unknown }>("select draft from fickle.profiles where account_id = fickle.me()");
  return draftSchema.parse(row?.draft ?? {});
}
export const saveDraft = (q: Query, d: Draft) => q("update fickle.profiles set draft = $1::text::jsonb, updated_at = now() where account_id = fickle.me()", [JSON.stringify(d)]);
// Each record is checked again just before it is written, so nothing unreadable can ever be stored.
export const saveProfile = (q: Query, p: Pick<Person, "safety" | "tastes">) =>
  q("update fickle.profiles set safety = $1::text::jsonb, tastes = $2::text::jsonb, updated_at = now() where account_id = fickle.me()", [JSON.stringify(p.safety), JSON.stringify(tastesSchema.parse(p.tastes))]);
export const saveHomeOrder = (q: Query, o: DayOrder) => q("update fickle.profiles set home_order = $1::text::jsonb where account_id = fickle.me()", [JSON.stringify(o)]);
export const saveKitchen = async (q: Query, kitchen: Kitchen) => {
  const k = kitchenSchema.parse(kitchen);
  await q("update fickle.kitchens set items = $1::text::jsonb, staples = $2::text::jsonb, notes = $3::text::jsonb, updated_at = now() where account_id = fickle.me()",
    [JSON.stringify(k.items), JSON.stringify(k.staples), JSON.stringify(k.notes)]);
};

/** Writes only the dishes that changed. */
export async function savePlan(q: Query, before: Plan, after: Plan): Promise<void> {
  const was = new Map(before.map((d, i) => [d.id, JSON.stringify([d, i])]));
  const gone = before.filter((d) => !after.some((x) => x.id === d.id)).map((d) => d.id);
  if (gone.length) await q("delete from fickle.plan_entries where account_id = fickle.me() and id = any($1::text[]::uuid[])", [gone]);
  for (const [i, d] of after.entries()) {
    if (was.get(d.id) === JSON.stringify([d, i])) continue;
    await q(`insert into fickle.plan_entries (id, account_id, date, meal, recipe_id, servings, cooked, position, flexible) values ($1::text::uuid, fickle.me(), $2::text::date, $3, $4, $5::int, $6::boolean, $7::int, $8::boolean)
      on conflict (id) do update set date = excluded.date, meal = excluded.meal, recipe_id = excluded.recipe_id, servings = excluded.servings, cooked = excluded.cooked, position = excluded.position, flexible = excluded.flexible`,
    [d.id, d.date, d.meal, d.recipeId, d.servings, d.cooked, i, d.flexible ?? false]);
  }
}

export async function loadShopping(q: Query, week: string): Promise<ShoppingState> {
  const [row] = await q<{ state: unknown }>("select state from fickle.shopping_weeks where account_id = fickle.me() and week = $1::text::date", [weekStart(week)]);
  return row ? shoppingStateSchema.parse(row.state) as ShoppingState : emptyShopping();
}
/** Every week before this one, for carrying over what was never bought (SHP-13). Oldest first. */
export async function loadEarlierShopping(q: Query, week: string): Promise<{ week: string; state: ShoppingState }[]> {
  const rows = await q<{ week: string; state: unknown }>(`select week::text as week, state from fickle.shopping_weeks where account_id = fickle.me() and week < $1::text::date
    and (jsonb_array_length(state->'own') > 0 or jsonb_array_length(state->'extras') > 0) order by week`, [weekStart(week)]);
  return rows.map((r) => ({ week: r.week, state: shoppingStateSchema.parse(r.state) as ShoppingState }));
}
export const saveShopping = (q: Query, week: string, s: ShoppingState) =>
  q(`insert into fickle.shopping_weeks (account_id, week, state) values (fickle.me(), $1::text::date, $2::text::jsonb)
    on conflict (account_id, week) do update set state = excluded.state, updated_at = now()`, [weekStart(week), JSON.stringify(shoppingStateSchema.parse(s))]);

/** RCP-12. An empty note is no note. */
export async function saveRecipeNote(q: Query, recipeId: string, note: string): Promise<void> {
  if (!note) await q("delete from fickle.recipe_notes where account_id = fickle.me() and recipe_id = $1", [recipeId]);
  else await q(`insert into fickle.recipe_notes (account_id, recipe_id, note) values (fickle.me(), $1, $2)
    on conflict (account_id, recipe_id) do update set note = excluded.note, updated_at = now()`, [recipeId, note]);
}
/** HOM-11. `on` false brings the reminder back. */
export const saveStarted = (q: Query, dish: string, startedFor: string | null) =>
  q("update fickle.plan_entries set started_for = $2 where account_id = fickle.me() and id = $1::text::uuid", [dish, startedFor]);

export type EventKind = "onboarded" | "shown" | "opened" | "saved" | "planned" | "cooked" | "rated" | "hidden" | "search_empty" | "kitchen_match" | "shopping_opened" | "feedback_sent";
export async function record(q: Query, kind: EventKind, x: { recipeId?: string; planEntry?: string; at?: number } = {}): Promise<string> {
  const [row] = await q<{ id: string }>("insert into fickle.events (account_id, kind, recipe_id, plan_entry, at) values (fickle.me(), $1, $2, $3::text::uuid, to_timestamp($4::float8 / 1000)) returning id",
    [kind, x.recipeId ?? null, x.planEntry ?? null, x.at ?? Date.now()]);
  return row!.id;
}

type FeedbackColumns = { rating?: Rating | null; rating_reason?: string | null; never_recommend?: boolean; not_now_at?: number | null; not_now_reason?: string | null };
/** Column names come from this file only, never from a request. */
export async function saveFeedback(q: Query, recipeId: string, x: FeedbackColumns): Promise<void> {
  const cols = Object.keys(x) as (keyof FeedbackColumns)[];
  const slot = (col: string, i: number) => (col === "not_now_at" ? `to_timestamp($${i + 2}::float8 / 1000)` : col === "never_recommend" ? `$${i + 2}::boolean` : `$${i + 2}::text`);
  await q(`insert into fickle.recipe_feedback (account_id, recipe_id, ${cols.join(", ")}) values (fickle.me(), $1, ${cols.map(slot).join(", ")})
    on conflict (account_id, recipe_id) do update set ${cols.map((c) => `${c} = excluded.${c}`).join(", ")}`, [recipeId, ...cols.map((c) => x[c] ?? null)]);
}
/** REC-02 needs to know when a recipe was last shown. Counted once a day. */
export async function markShown(q: Query, recipeIds: string[], now: number): Promise<void> {
  if (!recipeIds.length) return;
  await q("insert into fickle.events (account_id, kind, recipe_id, at) select fickle.me(), 'shown', r, to_timestamp($2::float8 / 1000) from unnest($1::text[]) r", [recipeIds, now]);
  await q(`insert into fickle.recipe_feedback (account_id, recipe_id, last_shown_at) select fickle.me(), r, to_timestamp($2::float8 / 1000) from unnest($1::text[]) r
    on conflict (account_id, recipe_id) do update set last_shown_at = excluded.last_shown_at`, [recipeIds, now]);
}
