import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAllRecipes } from "../src/catalogue.ts";
import { createAccount, type NewAccount } from "../src/server/accounts.ts";
import { migrate, openLocal, withoutNotes, type Db } from "../src/server/db.ts";
import { databaseChecks, settingsChecks, type Check } from "../src/server/ready.ts";
import * as s from "../src/server/service.ts";
import { catalogue } from "./helpers.ts";

const all = catalogue(loadAllRecipes()), none = catalogue([]), NOW = Date.UTC(2027, 0, 20, 6);
const stops = (x: Check[]) => x.filter((y) => y.is === "stop").map((y) => y.text).join(" ");
const warns = (x: Check[]) => x.filter((y) => y.is === "warn").map((y) => y.text).join(" ");
const good = { DATABASE_URL: "postgres://u:p@aws-0.pooler.supabase.com:6543/postgres", PILOT_CONTACT: "Asha" };

describe("go-live check: settings (TEC-09)", () => {
  it("is happy when everything is set", () => { expect(settingsChecks(good, all).every((x) => x.is === "ok")).toBe(true); });
  it("names each thing that is missing, and never repeats a secret", () => {
    expect(stops(settingsChecks({}, none))).toMatch(/0 recipes are published.*PILOT_CONTACT is empty.*DATABASE_URL is missing/);
    for (const PILOT_CONTACT of ["asha@example.com", "+91 98765 43210", "Asha 98765-43210"]) expect(stops(settingsChecks({ ...good, PILOT_CONTACT }, all))).toMatch(/looks like a phone number/);
    const { DATABASE_URL, ...rest } = good; expect(stops(settingsChecks({ ...rest, POSTGRES_URL: DATABASE_URL }, all))).toBe("");
    const direct = settingsChecks({ ...good, DATABASE_URL: "postgres://postgres:hush@db.abc.supabase.co:5432/postgres" }, all), elsewhere = settingsChecks({ ...good, DATABASE_URL: "postgres://u:hush@db.example.com:5432/postgres" }, all);
    expect(stops(direct)).toBe(""); expect(warns(direct)).toMatch(/Transaction pooler/); expect(warns(elsewhere)).toMatch(/DATABASE_CA is empty/); expect(JSON.stringify([direct, elsewhere])).not.toContain("hush");
  });
});
it("removes only the notes Vercel adds to the database address", () => {
  const a = "postgres://u.ref:p%40ss@aws-0.pooler.supabase.com:6543/postgres";
  expect(withoutNotes(`${a}?sslmode=require&supa=base-pooler.x`)).toBe(`${a}?sslmode=require`); expect(withoutNotes(a)).toBe(a); expect(withoutNotes("not an address")).toBe("not an address");
});
describe("go-live check: database", () => {
  let db: Db;
  beforeAll(async () => { db = await openLocal(); }, 40_000);
  afterAll(() => db.close());
  it("goes from empty to ready, and spots known passwords, open tables and people with too few recipes", async () => {
    const check = (c = all, madeUp: NewAccount[] = []) => databaseChecks(db, c, madeUp, NOW);
    expect(stops(await check())).toMatch(/npm run db:migrate/);
    await migrate(db); expect(stops(await check())).toMatch(/^0 tester accounts/);
    const known: NewAccount = { username: "t1", firstName: "T", password: "known", role: "tester" }, ids = [];
    for (let i = 1; i <= 10; i++) ids.push(await createAccount(db, i === 1 ? known : { username: `t${i}`, firstName: "T", password: `secret-${i}`, role: "tester" }));
    expect(stops(await check())).toBe(""); expect(warns(await check())).toMatch(/Nobody has set up/);
    expect(stops(await check(all, [known, { ...known, username: "t2" }]))).toMatch(/public in this project: t1\. /);
    const x: s.Ctx = { db, accountId: ids[0]!, catalogue: all, clock: { now: NOW, day: "2027-01-20", hour: 12 } };
    await s.answerStep(x, "diet", { pattern: "vegetarian" }); await s.answerStep(x, "allergies", { answer: "none" });
    for (const k of ["never", "tastes", "cooking", "nutrition"] as const) await s.answerStep(x, k, undefined);
    await s.finishOnboarding(x);
    expect((await check()).every((y) => y.is === "ok")).toBe(true);
    expect(stops(await check(catalogue(loadAllRecipes().slice(0, 5))))).toMatch(/t1 has only \d recipes that fit/);
    await db.exec("alter table fickle.kitchens disable row level security"); expect(stops(await check())).toMatch(/not protected/); await db.exec("alter table fickle.kitchens enable row level security");
  }, 60_000);
});
