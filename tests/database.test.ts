import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { accountForToken, changePassword, copyOfData, createAccount, deleteAccount, hashPassword, passwordMatches, randomPassword, signIn, signOut } from "../src/server/accounts.ts";
import { asAccount, migrate, openLocal, openOnline, type Db } from "../src/server/db.ts";

/** The same checks run against the local database and through the driver used online. */
describe.each(["local", "online driver"])("database: %s", (kind) => {
  let db: Db, a: string, b: string, stop = async () => {};
  beforeAll(async () => {
    if (kind === "local") { db = await openLocal(); stop = () => db.close(); } else {
      const { PGlite } = await import("@electric-sql/pglite");
      const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
      const inner = await PGlite.create();
      const server = new PGLiteSocketServer({ db: inner, port: 0, host: "127.0.0.1", maxConnections: 10 });
      await server.start();
      const [, port] = server.getServerConn().split(":");
      db = await openOnline(`postgres://postgres:postgres@127.0.0.1:${port}/postgres`);
      stop = async () => { await db.close(); await server.stop(); await inner.close(); };
    }
    expect(await migrate(db)).toEqual(["001_start.sql", "002_errors.sql", "003_notes_and_reminders.sql", "004_suggested_dishes.sql"]);
    expect(await migrate(db)).toEqual([]);
    a = await createAccount(db, { username: "Asha", firstName: "Asha", password: "right-one", role: "tester" });
    b = await createAccount(db, { username: "ben", firstName: "Ben", password: "other", role: "tester" });
  }, 40_000);
  afterAll(() => stop());

  it("keeps each account's records private, even when a query forgets to filter", async () => {
    for (const id of [a, b]) await asAccount(db, id, (q) => q("insert into fickle.saved_recipes (account_id, recipe_id) values ($1, 'chole')", [id]));
    expect(await asAccount(db, a, (q) => q("select account_id from fickle.saved_recipes"))).toEqual([{ account_id: a }]);
    expect(await asAccount(db, a, (q) => q("delete from fickle.saved_recipes where account_id = $1 returning 1", [b]))).toEqual([]);
    await expect(asAccount(db, a, (q) => q("insert into fickle.saved_recipes (account_id, recipe_id) values ($1, 'x')", [b]))).rejects.toThrow(/row-level security/);
    await expect(asAccount(db, a, (q) => q("update fickle.saved_recipes set account_id = $1", [b]))).rejects.toThrow(/row-level security/);
    expect(await db.tx((q) => q("select 1 from fickle.saved_recipes"))).toHaveLength(2);
  });
  it("protects every table that holds personal records", async () => {
    const open = await db.tx((q) => q("select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname = 'fickle' and relkind = 'r' and not relrowsecurity"));
    expect(open).toEqual([]);
    expect(await asAccount(db, "00000000-0000-0000-0000-000000000000", (q) => q("select 1 from fickle.profiles"))).toEqual([]);
  });
  it("hides passwords and sessions from requests made for a person", async () => {
    for (const s of ["select password_hash from fickle.accounts", "select * from fickle.sessions", "select * from fickle.sign_in_failures", "select * from fickle.errors", "insert into fickle.errors (day, version, source, place, name, spot) values (now(), '', 'page', '', '', '')", "update fickle.accounts set role = 'internal'"]) {
      await expect(asAccount(db, a, (q) => q(s))).rejects.toThrow(/permission denied/);
    }
    expect(await asAccount(db, a, (q) => q("select username from fickle.accounts"))).toEqual([{ username: "asha" }]);
  });
  it("undoes everything when part of a change fails", async () => {
    await expect(asAccount(db, a, async (q) => { await q("delete from fickle.saved_recipes"); throw new Error("stop"); })).rejects.toThrow("stop");
    expect(await asAccount(db, a, (q) => q("select 1 from fickle.saved_recipes"))).toHaveLength(1);
  });
  it("stores structured data without changing it", async () => {
    const data = { a: ["पनीर", "it's \"fine\"", null], n: 1.5 };
    await asAccount(db, a, (q) => q("update fickle.profiles set draft = $1::text::jsonb", [JSON.stringify(data)]));
    expect((await asAccount(db, a, (q) => q("select draft from fickle.profiles")))[0]).toEqual({ draft: data });
  });
  it("signs in, stays signed in and signs out", async () => {
    const s = await signIn(db, " ASHA ", "right-one");
    if (!s.ok) throw new Error("should sign in");
    expect(await accountForToken(db, s.token)).toMatchObject({ id: a, firstName: "Asha", onboarded: false, consentVersion: null });
    expect(await accountForToken(db, `${s.token}x`)).toBeUndefined();
    expect(JSON.stringify(await db.tx((q) => q("select * from fickle.sessions")))).not.toContain(s.token);
    await db.tx((q) => q("update fickle.sessions set expires_at = now() - interval '1 second'"));
    expect(await accountForToken(db, s.token)).toBeUndefined();
    const again = await signIn(db, "asha", "right-one");
    if (!again.ok) throw new Error("should sign in");
    await signOut(db, again.token);
    expect(await accountForToken(db, again.token)).toBeUndefined();
  });
  it("gives the same answer for a wrong name and a wrong password, then slows down", async () => {
    for (const name of ["ben", "nobody"]) {
      for (let i = 0; i < 5; i++) expect(await signIn(db, name, "wrong")).toEqual({ ok: false, reason: "no_match" });
      expect(await signIn(db, name, "other")).toEqual({ ok: false, reason: "slow_down" });
    }
    expect((await signIn(db, "asha", "right-one")).ok).toBe(true);
    await db.tx((q) => q("update fickle.sign_in_failures set blocked_until = now() - interval '1 second'"));
    expect((await signIn(db, "ben", "other")).ok).toBe(true);
  });
  it("lets only a few guesses through when many are sent at the same moment", async () => {
    const all = await Promise.all(Array.from({ length: 25 }, () => signIn(db, "carla", "guess", "198.51.100.7")));
    expect(all.filter((r) => !r.ok && r.reason === "no_match")).toHaveLength(5);
    // Right passwords never count against a network that people share.
    const tries = async () => (await db.tx((q) => q<{ failures: number }>("select failures from fickle.sign_in_failures where key = 'net:198.51.100.7'")))[0]!.failures;
    const before = await tries();
    for (let i = 0; i < 40; i++) expect((await signIn(db, "asha", "right-one", "198.51.100.7")).ok).toBe(true);
    expect(await tries()).toBe(before);
  });
  it("lets the owner change a password, copy one person's data and delete it (QLT-12)", async () => {
    const s = await signIn(db, "ben", "other");
    if (!s.ok) throw new Error("should sign in");
    await changePassword(db, "Ben", "brand-new");
    expect(await accountForToken(db, s.token)).toBeUndefined(); // signed out everywhere
    expect((await signIn(db, "ben", "other")).ok).toBe(false);
    expect((await signIn(db, "ben", "brand-new")).ok).toBe(true);

    const copy = await copyOfData(db, "ben");
    expect(copy).toMatchObject({ account: { username: "ben" }, saved_recipes: [{ recipe_id: "chole" }] });
    const holding = await db.tx((q) => q<{ t: string }>("select conrelid::regclass::text as t from pg_constraint where contype = 'f' and confrelid = 'fickle.accounts'::regclass"));
    expect(Object.keys(copy).sort()).toEqual(["account", ...holding.map((x) => x.t.replace("fickle.", "")).filter((t) => t !== "sessions")].sort());
    expect(JSON.stringify(copy)).not.toMatch(/scrypt|token/);

    await deleteAccount(db, "ben");
    for (const { t } of holding) expect(await db.tx((q) => q(`select 1 from ${t} where account_id = $1`, [b])), t).toEqual([]);
    expect(await db.tx((q) => q("select username from fickle.accounts"))).toEqual([{ username: "asha" }]);
    expect((await copyOfData(db, "asha"))["saved_recipes"]).toHaveLength(1); // nobody else is touched
    for (const work of [deleteAccount(db, "ben"), copyOfData(db, "ben"), changePassword(db, "ben", "x")]) await expect(work).rejects.toThrow("no account called ben");
  });
}, 60_000);

it("stores passwords only as salted hashes", async () => {
  const [x, y] = await Promise.all([hashPassword("same"), hashPassword("same")]);
  expect(x).not.toBe(y);
  expect(x).not.toContain("same");
  expect([await passwordMatches("same", x!), await passwordMatches("Same", x!), await passwordMatches("same", "broken")]).toEqual([true, false, false]);
  expect(randomPassword()).toMatch(/^([a-z2-9]{4}-){3}[a-z2-9]{4}$/);
});
