import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAllRecipes } from "../src/catalogue.ts";
import { createAccount } from "../src/server/accounts.ts";
import { asAccount, migrate, openLocal, type Db } from "../src/server/db.ts";
import { pilotPeople, pilotResults, type PilotEvent, type PilotPerson } from "../src/server/pilot.ts";
import * as s from "../src/server/service.ts";
import { markShown } from "../src/server/store.ts";
import { catalogue, profile } from "./helpers.ts";

const c = catalogue(loadAllRecipes()), NOW = Date.UTC(2027, 0, 20, 6), DAY = 86_400_000, MIN = 60_000;
const ev = (kind: PilotEvent["kind"], at: number, recipe: string | null = null, entry: string | null = null): PilotEvent => ({ kind, at, recipe, entry });
const one = (events: PilotEvent[], over: Partial<PilotPerson> = {}): PilotPerson => ({ username: "t", firstName: "T", onboarded: true, safety: profile(), profileAt: 0, events, feedback: [], ratings: [], ...over });
const met = (p: PilotPerson) => pilotResults([p], c, NOW).targets.map((t) => t.done);

describe("pilot targets (PRD 15.4)", () => {
  it("counts setting up, cooking and a relevance score of 4 or 5, using the latest score", () => {
    expect(met(one([], { onboarded: false, safety: null }))).toEqual([0, 0, 0, 0, 0]);
    const f = (score: number | null, at: number) => ({ type: "idea", message: "x", score, screen: "/", version: "1", at });
    expect(met(one([ev("cooked", NOW, "chole")], { feedback: [f(2, 1), f(4, 2), f(null, 3)] }))).toEqual([1, 1, 0, 0, 1]);
    expect(met(one([], { feedback: [f(5, 1), f(3, 2)] }))[4]).toBe(0);
  });
  it("credits kitchen matching only within half an hour, and never backwards", () => {
    const led = (gap: number) => met(one([ev("kitchen_match", NOW), ev("saved", NOW + gap, "chole")]))[2];
    expect([led(0), led(30 * MIN), led(31 * MIN), led(-MIN)]).toEqual([1, 1, 0, 0]);
    expect(met(one([ev("kitchen_match", NOW), ev("opened", NOW + MIN, "chole")]))[2]).toBe(0);
  });
  it("credits planning only for 3 dishes and coming back on a later day", () => {
    const plan = (n: number) => Array.from({ length: n }, () => ev("planned", NOW, "chole", "e"));
    expect(met(one([...plan(3), ev("shopping_opened", NOW + MIN)]))[3]).toBe(0);
    expect(met(one([...plan(2), ev("shopping_opened", NOW + DAY)]))[3]).toBe(0);
    for (const later of [ev("shopping_opened", NOW + DAY), ev("cooked", NOW + DAY, "chole", "e"), ev("planned", NOW + DAY, "chole", "e")]) expect(met(one([...plan(3), later]))[3]).toBe(1);
    expect(met(one([...plan(3), ev("cooked", NOW + DAY, "chole")]))[3]).toBe(0); // cooked without the plan
  });
  it("raises an alarm for a conflicting recipe shown since the profile last changed, and for too few recipes", () => {
    const allergic = profile({ allergies: { answer: "some", allergens: ["peanut"], ingredients: [] } });
    const r = (at: number) => pilotResults([one([ev("shown", at, "kanda-poha"), ev("shown", at, "chole")], { safety: allergic, profileAt: NOW })], c, NOW).conflicts;
    expect(r(NOW + 1)).toEqual([{ username: "t", recipe: "Kanda Poha" }]);
    expect(r(NOW - 1)).toEqual([]);
    const strict = profile({ diet: { pattern: "vegan" }, allergies: { answer: "some", allergens: ["wheat_gluten", "mustard"], ingredients: ["coriander-leaves", "turmeric", "coconut", "jaggery"] } });
    expect(pilotResults([one([], { safety: strict })], c, NOW).tooFew).toHaveLength(1);
  });
});

describe("reading the database", () => {
  let db: Db;
  beforeAll(async () => { db = await openLocal(); await migrate(db); }, 40_000);
  afterAll(() => db.close());
  it("adds up what testers really did, and leaves out the internal account", async () => {
    const accountId = await createAccount(db, { username: "asha", firstName: "Asha", password: "x", role: "tester" });
    await createAccount(db, { username: "internal", firstName: "I", password: "x", role: "internal" });
    const x: s.Ctx = { db, accountId, catalogue: c, clock: { now: NOW, day: "2027-01-20", hour: 12 } };
    await s.answerStep(x, "diet", { pattern: "vegetarian" }); await s.answerStep(x, "allergies", { answer: "none" });
    for (const k of ["never", "tastes", "cooking", "nutrition"] as const) await s.answerStep(x, k, undefined);
    await s.finishOnboarding(x);
    await s.note(x, "kitchen_match"); await s.saveRecipe(x, "chole", true); await s.cookedRecipe(x, "chole", 2); await s.rate(x, "chole", "loved", "too_spicy");
    await asAccount(db, accountId, (q) => markShown(q, ["chole", "dal-tadka"], NOW));
    await s.sendFeedback(x, { type: "idea", message: "More dals <b>please</b>", score: 5, screen: "/" }, "0.1.0");
    const r = pilotResults(await pilotPeople(db), c, NOW);
    expect(r.each).toHaveLength(1);
    expect(r.each[0]).toMatchObject({ username: "asha", saved: 1, cooked: 1, kitchen: 1, score: 5, conflicts: [], quiet: false, activeDays: 1 });
    expect(r.targets.map((t) => t.done)).toEqual([1, 1, 1, 0, 1]);
    expect(r.recipes[0]).toMatchObject({ id: "chole", shown: 1, saved: 1, cooked: 1, ratings: [["loved", 1]], reasons: [["too_spicy", 1]] });
    expect(r.feedback[0]).toMatchObject({ message: "More dals <b>please</b>", username: "asha" });
  });
});
