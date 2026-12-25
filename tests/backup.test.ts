import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAllRecipes } from "../src/catalogue.ts";
import { createAccount, deleteAccount, signIn } from "../src/server/accounts.ts";
import { countOf, readBackup, restoreBackup, sameRecords, takeBackup, withoutPerson, type Backup } from "../src/server/backup.ts";
import { asAccount, migrate, openLocal, openOnline, type Db } from "../src/server/db.ts";
import * as s from "../src/server/service.ts";
import { catalogue } from "./helpers.ts";

const NOW = Date.UTC(2027, 0, 20, 6), all = catalogue(loadAllRecipes());
const tables = ["profiles", "kitchens", "saved_recipes", "recipe_feedback", "plan_entries", "shopping_weeks", "events", "tester_feedback", "recipe_notes"];

/** Saved through the driver used online, in a database that keeps a different time zone, and restored into a local one. */
describe("backups (TEC-13)", () => {
  let live: Db, spare: Db, stop = async () => {}, backup: Backup, asha: string;
  beforeAll(async () => {
    const { PGlite } = await import("@electric-sql/pglite"), { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
    const inner = await PGlite.create(), server = new PGLiteSocketServer({ db: inner, port: 0, host: "127.0.0.1", maxConnections: 10 });
    await server.start();
    live = await openOnline(`postgres://postgres:postgres@127.0.0.1:${server.getServerConn().split(":")[1]}/postgres`);
    stop = async () => { await live.close(); await server.stop(); await inner.close(); await spare.close(); };
    await live.exec("alter database postgres set timezone = 'Asia/Kolkata'; set timezone = 'Asia/Kolkata'");
    await migrate(live); spare = await openLocal(); await migrate(spare);
    asha = await createAccount(live, { username: "asha", firstName: "Asha", password: "right-one", role: "tester" });
    const ben = await createAccount(live, { username: "ben", firstName: "Ben", password: "other", role: "tester" });
    for (const id of [asha, ben]) {
      const x: s.Ctx = { db: live, accountId: id, catalogue: all, clock: { now: NOW, day: "2027-01-20", hour: 12 } };
      await s.agree(x); await s.answerStep(x, "diet", { pattern: "vegetarian" }); await s.answerStep(x, "allergies", { answer: "none" });
      for (const k of ["never", "tastes", "cooking", "nutrition"] as const) await s.answerStep(x, k, undefined);
      await s.finishOnboarding(x);
      await asAccount(live, id, async (q) => {
        await q("insert into fickle.saved_recipes (account_id, recipe_id) values ($1, 'chole')", [id]);
        await q("insert into fickle.recipe_feedback (account_id, recipe_id, rating, rating_reason) values ($1, 'chole', 'loved', 'It’s “great” 🍛 \\ \n यम')", [id]);
        await q("insert into fickle.recipe_notes (account_id, recipe_id, note) values ($1, 'chole', 'Less salt\n“kids” 🍛')", [id]);
        await q("insert into fickle.plan_entries (id, account_id, date, meal, recipe_id, servings, position) values (gen_random_uuid(), $1, '2027-01-20', 'dinner', 'chole', 4, 0)", [id]);
        await q("insert into fickle.shopping_weeks (account_id, week, state) values ($1, '2027-01-18', '{\"own\":[null,1.25,\"x\"]}')", [id]);
        await q("insert into fickle.tester_feedback (account_id, type, message, screen, app_version) values ($1, 'idea', 'More snacks', '/', '0')", [id]);
      });
    }
    expect((await signIn(live, "asha", "right-one")).ok).toBe(true);
    backup = readBackup(JSON.stringify(await takeBackup(live, NOW)));
  }, 60_000);
  afterAll(() => stop());

  it("holds every table with personal records, and no sign-ins", () => {
    expect(Object.keys(backup.tables).sort()).toEqual(["accounts", ...tables].sort());
    for (const t of tables) expect(backup.tables[t]!.length, t).toBeGreaterThan(0);
    expect(countOf(backup).people).toBe(2); expect(JSON.stringify(backup)).not.toContain("token_hash");
  });
  it("restores into an empty database exactly, and people can sign in again", async () => {
    await restoreBackup(spare, backup);
    expect(sameRecords(await takeBackup(spare, NOW), backup)).toBe(true);
    expect((await signIn(spare, "asha", "right-one")).ok).toBe(true); expect((await signIn(spare, "asha", "wrong")).ok).toBe(false);
    const seen = await asAccount(spare, asha, (q) => q("select account_id from fickle.saved_recipes")); expect(seen).toEqual([{ account_id: asha }]); // still private
  });
  it("puts lost and changed records back, removes later ones, and signs everyone out", async () => {
    await deleteAccount(live, "ben"); await live.tx((q) => q("update fickle.plan_entries set servings = 9")); await createAccount(live, { username: "late", firstName: "L", password: "x", role: "tester" });
    expect(sameRecords(await takeBackup(live, NOW), backup)).toBe(false);
    await restoreBackup(live, backup);
    expect(sameRecords(await takeBackup(live, NOW), backup)).toBe(true);
    expect(await live.tx((q) => q("select 1 from fickle.sessions"))).toEqual([]);
  });
  it("changes nothing if any part of the backup is wrong", async () => {
    const bad = structuredClone(backup); bad.tables["tester_feedback"]![0]!["type"] = "not a type";
    await expect(restoreBackup(live, bad)).rejects.toThrow(); 
    await expect(restoreBackup(live, { ...backup, versions: [...backup.versions, "999_future.sql"] })).rejects.toThrow(/newer version/);
    const odd = structuredClone(backup); odd.tables["events"]![0]!["surprise"] = 1; await expect(restoreBackup(live, odd)).rejects.toThrow(/doesn't know/);
    expect(sameRecords(await takeBackup(live, NOW), backup)).toBe(true);
    for (const t of ["", "null", "[]", "{", "{\"format\":1}", JSON.stringify({ ...backup, tables: { accounts: [] } })]) expect(() => readBackup(t), t).toThrow(/isn't a complete/);
  });
  it("copies a database from before notes and reminders existed, and restores that copy into today's", async () => {
    const old = await openLocal(), later = await openLocal();
    try {
      for (const d of [old, later]) await migrate(d);
      await createAccount(old, { username: "early", firstName: "E", password: "x", role: "tester" });
      await old.exec("drop table fickle.recipe_notes; alter table fickle.kitchens drop column spices_seen; alter table fickle.plan_entries drop column started_for; delete from public.fickle_migrations where name like '003%'");
      const taken = await takeBackup(old, NOW), { recipe_notes: _, ...without } = taken.tables;
      for (const b of [taken, { ...taken, tables: without }]) {
        const read = readBackup(JSON.stringify(b)); await restoreBackup(later, read);
        expect(sameRecords(await takeBackup(later, NOW), read)).toBe(true);
      }
      await expect(async () => readBackup(JSON.stringify({ ...backup, tables: without }))).rejects.toThrow(/isn't a complete/);
    } finally { await old.close(); await later.close(); }
  }, 30_000);
  it("refuses to run if a new table was forgotten", async () => {
    await spare.exec("create table fickle.new_thing (a int)"); await expect(takeBackup(spare, NOW)).rejects.toThrow(/new_thing/); await spare.exec("drop table fickle.new_thing");
  });
  it("can take one person out of a backup (QLT-12)", async () => {
    const left = withoutPerson(backup, "asha")!; expect(JSON.stringify(left)).not.toContain(asha); expect(countOf(left).people).toBe(1);
    expect(withoutPerson(backup, "nobody")).toBeUndefined();
    await restoreBackup(spare, left); expect(sameRecords(await takeBackup(spare, NOW), left)).toBe(true);
  });
});
