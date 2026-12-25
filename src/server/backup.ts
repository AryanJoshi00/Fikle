import type { Db, Query } from "./db.ts";

/** A copy of everything people have saved (TEC-13). Used only by scripts/backup.ts and scripts/tester.ts. Nothing in the app calls this. */
export interface Backup { format: 1; takenAt: string; versions: string[]; tables: Record<string, Record<string, unknown>[]> }
/** Accounts come first, because everything else belongs to one. */
const KEPT = ["accounts", "profiles", "kitchens", "saved_recipes", "recipe_feedback", "plan_entries", "shopping_weeks", "events", "tester_feedback", "recipe_notes"];
/** Kept tables that came later, with the change that made them. A database or backup from before that has none of it. */
const ADDED: Record<string, string> = { recipe_notes: "003_notes_and_reminders.sql" };
/** Sign-ins are not kept, so a restore signs everyone out. Errors belong to nobody. */
const LEFT_OUT = ["sessions", "sign_in_failures", "errors"];

const versionsOf = async (q: Query) => (await q<{ name: string }>("select name from public.fickle_migrations order by name")).map((r) => r.name);
async function columnsOf(q: Query): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  for (const r of await q<{ t: string; c: string }>("select table_name as t, column_name as c from information_schema.columns where table_schema = 'fickle'")) out.set(r.t, (out.get(r.t) ?? new Set()).add(r.c));
  const forgotten = [...out.keys()].filter((t) => !KEPT.includes(t) && !LEFT_OUT.includes(t));
  if (forgotten.length) throw new Error(`the backup doesn't know about ${forgotten.join(", ")}. Add it to src/server/backup.ts`);
  return out;
}

export const takeBackup = (db: Db, now: number): Promise<Backup> => db.tx(async (q) => {
  await q("set transaction isolation level repeatable read, read only"); // one moment in time, even while people use the app
  await q("set local timezone = 'UTC'"); // so that times read the same from any database
  const have = await columnsOf(q);
  const tables: Backup["tables"] = {};
  for (const t of KEPT) tables[t] = !have.has(t) && ADDED[t] ? [] : (await q<{ row: Record<string, unknown> }>(`select to_jsonb(t) as row from fickle.${t} t order by to_jsonb(t)::text`)).map((r) => r.row);
  return { format: 1, takenAt: new Date(now).toISOString(), versions: await versionsOf(q), tables };
});

export function readBackup(text: string): Backup {
  let b: Partial<Backup> | null = null;
  try { b = JSON.parse(text) as Partial<Backup> | null; } catch { /* said below */ }
  for (const [t, since] of Object.entries(ADDED)) if (b?.tables && Array.isArray(b.versions) && !b.versions.includes(since)) b.tables[t] ??= [];
  if (b?.format !== 1 || !Array.isArray(b.versions) || !b.tables || !KEPT.every((t) => Array.isArray(b.tables![t]))) throw new Error("that file isn't a complete Fickle backup. Nothing was changed.");
  return b as Backup;
}

/** Puts the database back exactly as it was. Everything saved since is replaced. It all works, or nothing changes. */
export const restoreBackup = (db: Db, b: Backup): Promise<void> => db.tx(async (q) => {
  const have = await versionsOf(q), columns = await columnsOf(q);
  if (b.versions.some((v) => !have.includes(v))) throw new Error("this backup is from a newer version of Fickle. Run: npm run db:migrate");
  await q("lock table fickle.accounts in access exclusive mode"); // the app waits until this is finished
  await q("delete from fickle.accounts");
  await q("delete from fickle.sign_in_failures");
  for (const t of KEPT) {
    const rows = b.tables[t]!; if (!rows.length) continue;
    const names = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    if (names.some((n) => !columns.get(t)?.has(n))) throw new Error(`the backup has something in ${t} that this version doesn't know. Nothing was changed.`);
    const list = names.map((n) => `"${n}"`).join(", ");
    for (let i = 0; i < rows.length; i += 500) await q(`insert into fickle.${t} (${list}) select ${list} from jsonb_populate_recordset(null::fickle.${t}, $1::text::jsonb)`, [JSON.stringify(rows.slice(i, i + 500))]);
  }
});

/** Whether `now` holds exactly what `b` does. Columns added since `b` was made are not in it, so they are not compared. */
export const sameRecords = (now: Backup, b: Backup): boolean => KEPT.every((t) => {
  const names = [...new Set(b.tables[t]!.flatMap((r) => Object.keys(r)))].sort();
  const rows = (x: Backup) => JSON.stringify(x.tables[t]!.map((r) => JSON.stringify(names.map((n) => r[n] ?? null))).sort());
  return rows(now) === rows(b);
});
export const countOf = (b: Backup) => ({ people: b.tables["accounts"]!.length, records: KEPT.slice(1).reduce((n, t) => n + b.tables[t]!.length, 0) });

/** QLT-12: when someone's data is deleted, it must leave the backups too. Undefined if they aren't in this one. */
export function withoutPerson(b: Backup, username: string): Backup | undefined {
  const gone = new Set(b.tables["accounts"]!.filter((a) => a["username"] === username).map((a) => a["id"]));
  if (!gone.size) return undefined;
  return { ...b, tables: Object.fromEntries(Object.entries(b.tables).map(([t, rows]) => [t, rows.filter((r) => !gone.has(t === "accounts" ? r["id"] : r["account_id"]))])) };
}
