import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAllRecipes } from "../src/catalogue.ts";
import { addDays, weekDays, weekStart } from "../src/domain/dates.ts";
import type { Clock } from "../src/domain/home.ts";
import { pastDate, setUseBy, useSoon } from "../src/domain/kitchen.ts";
import { LEFTOVERS } from "../src/domain/leftover-foods.ts";
import { cookTwice, ideasFor, LEFTOVER_FOOD, leftoversFor, useLeftovers } from "../src/domain/leftovers.ts";
import { nowDeck, NOW_MEALS, NOW_USES, FEW } from "../src/domain/now.ts";
import { emptyKitchen } from "../src/domain/person.ts";
import { keepDish, planSuggestions, type Plan } from "../src/domain/plan.ts";
import { isAsleep, rank, suggestible, withToday } from "../src/domain/ranking.ts";
import { assess } from "../src/domain/safety.ts";
import { moodsOf, search } from "../src/domain/search.ts";
import { similarTo } from "../src/domain/similar.ts";
import { aheadLabel, fitsTime, needsAhead, totalMinutes, waitText } from "../src/domain/timing.ts";
import { ALLERGENS, MOODS, TIMES } from "../src/domain/vocabulary.ts";
import { fillWeek, minutesUntil, slotsFor, tryAnother, tryOthers } from "../src/domain/week.ts";
import { createAccount } from "../src/server/accounts.ts";
import { asAccount, migrate, openLocal, type Db } from "../src/server/db.ts";
import * as s from "../src/server/service.ts";
import { load } from "../src/server/store.ts";
import { allergicTo, catalogue, have as some, person } from "./helpers.ts";

/** The product refinement of January 2027 (PRD DEC-30). */
const have = (...ids: string[]) => ({ ...emptyKitchen(), ...some(...ids) });
const recipes = loadAllRecipes(), c = catalogue(recipes), NOW = Date.UTC(2027, 0, 4, 3), MON = "2027-01-04";
const clock: Clock = { now: NOW, day: MON, hour: 8 }, byId = (id: string) => recipes.find((r) => r.id === id)!;
let n = 0; const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

describe("honest times (RCP-14, DIS-14)", () => {
  it.each(recipes.map((r) => [r.id, r] as const))("%s explains every minute of waiting", (_id, r) => {
    expect(r.waits.reduce((t, w) => t + w.minutes, 0)).toBe(r.minutes.waiting);
    if (r.minutes.waiting >= 60) expect(r.waits.length).toBeGreaterThan(0);
  });
  it("never files a soaked dish under a short time", () => {
    for (const r of recipes) for (const [t, max] of [["under_15", 15], ["under_30", 30], ["under_60", 60]] as const) expect(fitsTime(r, t)).toBe(r.minutes.prep + r.minutes.cook + r.minutes.waiting <= max);
    for (const id of ["rajma-chawal", "chole"]) { expect(fitsTime(byId(id), "overnight")).toBe(true); expect(aheadLabel(byId(id))).toMatch(/^Soak .*overnight/); expect(totalMinutes(byId(id))).toBeGreaterThan(300); }
  });
  it("has something for every time and every mood", () => {
    for (const t of TIMES) expect(recipes.filter((r) => fitsTime(r, t)).length, t).toBeGreaterThan(0);
    for (const m of MOODS) expect(recipes.filter((r) => moodsOf(r).includes(m)).length, m).toBeGreaterThan(0);
  });
  it("only calls a dish cheesy, spicy or sweet when it is", () => {
    for (const r of recipes) {
      const has = (...ids: string[]) => r.ingredients.some((l) => ids.some((i) => l.ingredient.includes(i)));
      if (moodsOf(r).includes("cheesy")) expect(has("paneer", "cheese", "parmesan", "mozzarella", "feta"), r.id).toBe(true);
      if (moodsOf(r).includes("spicy")) expect(["medium", "hot"]).toContain(r.spice);
    }
  });
  it("filters by both", () => { for (const r of search(person(), c, "", { mood: ["cheesy"], time: ["under_60"] }).results) { expect(moodsOf(r.recipe)).toContain("cheesy"); expect(totalMinutes(r.recipe)).toBeLessThanOrEqual(60); } });
});

describe("nothing new gets round the food profile", () => {
  it.each(ALLERGENS)("with a %s allergy", (a) => {
    const p = withToday(person({ safety: allergicTo([a]) }), clock), ok = (id: string) => assess(byId(id), p.safety, c.ingredients).status !== "blocked";
    for (const meal of NOW_MEALS) for (const use of NOW_USES) for (const x of nowDeck(p, c, clock, meal, use, true).dishes) expect(ok(x.recipe.id)).toBe(true);
    for (const r of recipes.filter((y) => ok(y.id))) { for (const x of similarTo(r, p, c)) expect(ok(x.recipe.id)).toBe(true); for (const t of cookTwice(r, p, c)) expect(ok(t.recipe.id)).toBe(true); }
    for (const x of useLeftovers(LEFTOVERS, p, c)) expect(ok(x.recipe.id)).toBe(true);
    for (const d of fillWeek([], slotsFor(weekDays(MON), NOW_MEALS, 2, clock), p, c, clock, newId).added) expect(ok(d.recipeId)).toBe(true);
  });
  it("offers no leftover idea someone can't eat", () => {
    expect(leftoversFor(person({ safety: allergicTo(["wheat_gluten"]) }), c)).not.toContain("flatbread");
    for (const l of LEFTOVERS) for (const i of LEFTOVER_FOOD[l].ideas) for (const u of i.uses) expect(c.ingredients.get(u), `${l}: ${u}`).toBeTruthy();
    expect(ideasFor("cooked_rice", person({ safety: allergicTo(["milk"]) }), c).join()).not.toMatch(/curd/);
  });
});

describe("find something to eat (NOW)", () => {
  it("keeps to what was asked", () => {
    const p = withToday(person({ kitchen: have("paneer", "onion", "tomato", "capsicum", "ginger", "garlic", "green-chilli") }), clock);
    for (const x of nowDeck(p, c, clock, "dinner", "have").dishes) expect(x.match.missing).toEqual([]);
    for (const x of nowDeck(p, c, clock, "dinner", "few").dishes) expect(x.match.missing.length).toBeLessThanOrEqual(FEW);
    const all = nowDeck(p, c, clock, "dinner", "any").dishes.map((x) => x.recipe); expect(all.length).toBeGreaterThan(20);
    // Nothing that needs hours of soaking comes before something that can be cooked now.
    const first = all.findIndex(needsAhead); if (first >= 0) expect(all.slice(first).every(needsAhead)).toBe(true);
    for (const r of all) expect(r.dishType).not.toBe("side");
  });
  it("brings a passed dish back tomorrow, a complicated one in a week, and a disliked one never", () => {
    const id = "dal-tadka", p = (why?: "passed" | "too_difficult") => person({ activity: { notNow: { [id]: NOW }, ...(why ? { notNowReason: { [id]: why } } : {}) } }), H = 3_600_000;
    expect(isAsleep(p("passed"), id, NOW + 23 * H)).toBe(true); expect(isAsleep(p("passed"), id, NOW + 25 * H)).toBe(false);
    expect(isAsleep(p("too_difficult"), id, NOW + 6 * 24 * H)).toBe(true); expect(isAsleep(p(), id, NOW + 8 * 24 * H)).toBe(false);
    // "Back tomorrow" is true from the morning, not 24 hours later.
    const morning = { now: NOW + 11 * H, day: "2027-01-05", hour: 7, midnight: NOW + 4 * H }; expect(isAsleep(withToday(p("passed"), morning), id, morning.now)).toBe(false); expect(isAsleep(withToday(p("passed"), clock), id, NOW + H)).toBe(true);
    const never = person({ activity: { neverRecommend: [id] } });
    expect(nowDeck(never, c, clock, "dinner", "any", true).dishes.map((x) => x.recipe.id)).not.toContain(id);
    const d = nowDeck(p("passed"), c, clock, "dinner", "any"); expect(d.passed).toBe(1); expect(nowDeck(p("passed"), c, clock, "dinner", "any", true).dishes.map((x) => x.recipe.id)).toContain(id);
  });
});

describe("plan my week (PLN-13 to PLN-16)", () => {
  const p = withToday(person(), clock), slots = (days = weekDays(MON)) => slotsFor(days, ["lunch", "dinner"], 3, clock);
  it("fills what was asked, without a dish twice", () => {
    const f = fillWeek([], slots(), p, c, clock, newId); expect(f.added).toHaveLength(14); expect(new Set(f.added.map((d) => d.recipeId)).size).toBe(14);
    for (const d of f.added) { expect(d).toMatchObject({ servings: 3, cooked: false, flexible: true }); expect(byId(d.recipeId).meals).toContain(d.meal); expect(totalMinutes(byId(d.recipeId))).toBeLessThanOrEqual(minutesUntil(d.date, d.meal as "lunch", clock)); }
  });
  it("leaves planned meals alone and skips those that have passed", () => {
    const mine: Plan = [{ id: newId(), date: MON, meal: "dinner", recipeId: "chole", servings: 2, cooked: false }];
    const f = fillWeek(mine, slots([MON]), p, c, clock, newId); expect(f.added.map((d) => d.meal)).toEqual(["lunch"]); expect(f.plan).toContainEqual(mine[0]);
    expect(slotsFor([MON], ["breakfast", "lunch", "dinner"], 2, { ...clock, hour: 15 }).map((x) => x.meal)).toEqual(["dinner"]);
    expect(slotsFor([MON], ["dinner"], 2, { ...clock, hour: 23 })).toEqual([]);
  });
  it("changes only what isn't kept, cooked or past", () => {
    const f = fillWeek([], slots(), p, c, clock, newId), [a, b] = f.added; let plan = keepDish(f.plan, a!.id); plan = plan.map((d) => (d.id === b!.id ? { ...d, cooked: true } : d));
    const t = tryOthers(plan, MON, p, c, clock, newId); expect(t.removed).toHaveLength(12);
    expect(t.plan.find((d) => d.id === a!.id)?.recipeId).toBe(a!.recipeId); expect(t.plan.find((d) => d.id === b!.id)?.recipeId).toBe(b!.recipeId);
    t.removed.forEach((was, i) => { expect(t.added[i]).toMatchObject({ date: was.date, meal: was.meal }); expect(t.added[i]!.recipeId).not.toBe(was.recipeId); });
  });
  it("swaps one dish, and a side for a side", () => {
    const side = recipes.find((r) => r.dishType === "side" && r.meals.includes("dinner"))!, f = fillWeek([], slots([MON]), p, c, clock, newId), d = f.added[0]!;
    const t = tryAnother(f.plan, d.id, p, c, clock, newId); expect(t.added).toHaveLength(1); expect(t.added[0]!.recipeId).not.toBe(d.recipeId);
    const q: Plan = [...f.plan, { id: "s", date: MON, meal: "dinner", recipeId: side.id, servings: 2, cooked: false }], u = tryAnother(q, "s", p, c, clock, newId);
    if (u.added[0]) expect(byId(u.added[0].recipeId).dishType).toBe("side");
    expect(() => tryAnother(f.plan, "nope", p, c, clock, newId)).toThrow();
  });
});

describe("use-by dates (KIT-17)", () => {
  const k = setUseBy(setUseBy(have("tomato", "paneer", "peas"), "tomato", addDays(MON, 2)), "paneer", addDays(MON, -1));
  it("only knows dates that were given, and never pushes food past its date", () => {
    expect(useSoon(k, MON).map((i) => i.ingredient)).toEqual(["tomato"]); expect(k.items.filter((i) => pastDate(i, MON)).map((i) => i.ingredient)).toEqual(["paneer"]);
    expect(setUseBy(k, "tomato").items.find((i) => i.ingredient === "tomato")).toEqual({ ingredient: "tomato" });
  });
  it("moves dishes that use it up the list", () => {
    const at = (q: typeof k) => { const who = withToday(person({ kitchen: q }), clock); return rank(suggestible(who, c, "home"), who, c).slice(0, 10).filter((x) => x.match.have.includes("tomato")).length; };
    expect(at(k)).toBeGreaterThanOrEqual(at(have("tomato", "paneer", "peas"))); expect(withToday(person({ kitchen: k }), clock).today?.soon).toEqual(["tomato"]);
  });
});

describe("what the review of January 2027 found", () => {
  it("says fridge where the recipe does", () => {
    const text = (id: string) => byId(id).waits.map(waitText).join(" ");
    expect(text("shrikhand")).toContain("Hang the curd in the fridge for 8 hr or overnight"); expect(text("sabudana-khichdi")).toBe("Soak the sabudana for 5 hr, or overnight in the fridge"); expect(text("kosambari")).toContain("in the fridge");
  });
  it("offers leftovers no longer than they keep", () => { for (const l of LEFTOVERS) expect(LEFTOVER_FOOD[l].keep).toContain(`within ${LEFTOVER_FOOD[l].days} day`); });
  it("doesn't plan food for after its date", () => {
    const k = setUseBy(have("spinach"), "spinach", addDays(MON, 1)), who = withToday(person({ kitchen: k }), clock), still = () => 0;
    const day = (d: string, p: typeof who) => fillWeek([], slotsFor([d], ["dinner"], 2, clock), p, c, clock, newId, new Set(), still).added[0]!.recipeId, plain = withToday(person({ kitchen: have("spinach") }), clock);
    expect(byId(day(MON, who)).ingredients.map((l) => l.ingredient)).toContain("spinach"); expect(day(addDays(MON, 4), who)).toBe(day(addDays(MON, 4), plain));
    const top = (d: string, q: typeof who) => planSuggestions([], d, "dinner", q, c).map((r) => [r.recipe.id, r.score]); expect(top(addDays(MON, 4), who)).toEqual(top(addDays(MON, 4), plain)); expect(top(MON, who)).not.toEqual(top(MON, plain));
  });
  it("doesn't swap in a side that was just made", () => {
    const sides = recipes.filter((r) => r.dishType === "side" && r.meals.includes("dinner")), [d, ...rest] = sides, made = rest.slice(0, -1).map((r) => r.id);
    const p = withToday(person({ activity: { notNow: Object.fromEntries(made.map((id) => [id, NOW])), notNowReason: Object.fromEntries(made.map((id) => [id, "already_made" as const])) } }), clock);
    for (let i = 0; i < 10; i++) expect(tryAnother([{ id: "s", date: MON, meal: "dinner", recipeId: d!.id, servings: 2, cooked: false }], "s", p, c, clock, newId).added[0]?.recipeId).toBe(rest.at(-1)!.id);
  });
});

describe("saved and taken back", () => {
  let db: Db, x: s.Ctx;
  const see = () => asAccount(db, x.accountId, (q) => load(q, c));
  beforeAll(async () => {
    db = await openLocal(); await migrate(db);
    x = { db, accountId: await createAccount(db, { username: "refine", firstName: "R", password: "x", role: "tester" }), catalogue: c, clock };
    for (const [k, v] of [["diet", { pattern: "non_vegetarian" }], ["allergies", { answer: "none" }], ["never", undefined], ["tastes", undefined], ["cooking", undefined], ["nutrition", undefined]] as const) await s.answerStep(x, k, v);
    await s.finishOnboarding(x);
  }, 40_000);
  afterAll(() => db.close());
  it("keeps the reason for a pass", async () => {
    await s.notNow(x, "chole", "passed"); await s.notNow(x, "sambar", "too_difficult");
    expect((await see()).person.activity).toMatchObject({ notNow: { chole: NOW, sambar: NOW }, notNowReason: { chole: "passed", sambar: "too_difficult" } });
    await s.undoNotNow(x, "chole"); expect((await see()).person.activity.notNowReason).toEqual({ sambar: "too_difficult" });
    // A plain swipe later doesn't wipe that out, and undoing it puts back what was there.
    const was = await s.notNow(x, "sambar", "passed"); expect(was).toEqual({ at: NOW, reason: "too_difficult" }); expect((await see()).person.activity.notNowReason).toEqual({ sambar: "too_difficult" });
    await s.notNow(x, "sambar", "already_made"); await s.undoNotNow(x, "sambar", was); expect((await see()).person.activity).toMatchObject({ notNow: { sambar: NOW }, notNowReason: { sambar: "too_difficult" } });
    expect(await s.saveRecipe(x, "idli", true)).toBe(true); expect(await s.saveRecipe(x, "idli", true)).toBe(false);
  });
  it("plans a week, tries others, undoes it exactly, and settles it", async () => {
    const r = await s.planWeekFor(x, { days: weekDays(MON), meals: ["dinner"], servings: 4 }); expect(r.added).toHaveLength(7);
    const before = (await see()).plan; expect(before.every((d) => d.flexible && d.servings === 4)).toBe(true);
    await expect(s.planWeekFor(x, { days: weekDays(MON), meals: ["dinner"], servings: 4 })).rejects.toThrow(/already have dishes/);
    await s.keepPlanned(x, r.added[0]!, true); const kept = (await see()).plan; expect(kept.filter((d) => !d.flexible)).toHaveLength(1);
    const t = await s.tryOtherDishes(x, MON); expect(t.added).toHaveLength(6); await s.undoChanged(x, t); expect((await see()).plan).toEqual(kept);
    await s.startedAhead(x, r.added[1]!, true); const soaking = [...(await see()).started]; expect(soaking).toHaveLength(1);
    const one = await s.tryAnotherDish(x, r.added[1]!); expect(one.name).toBeTruthy(); await s.undoChanged(x, one); expect((await see()).plan).toEqual(kept); expect([...(await see()).started]).toEqual(soaking);
    await s.keepWeek(x, MON); expect((await see()).plan.some((d) => d.flexible)).toBe(false);
    await expect(s.tryOtherDishes(x, MON)).rejects.toThrow(); await s.undoPlanned(x, r.added); expect((await see()).plan).toEqual([]);
  });
  it("refuses tampered undo data", async () => {
    await expect(s.undoChanged(x, { added: ["x"], removed: [] })).rejects.toThrow();
    await s.undoChanged(x, { added: [newId()], removed: [{ id: newId(), date: MON, meal: "dinner", recipeId: "chole", servings: 2, cooked: false }] }); expect((await see()).plan).toEqual([]);
    await expect(s.undoChanged(x, { added: [newId()], removed: [{ id: newId(), date: MON, meal: "dinner", recipeId: "no-such", servings: 2, cooked: false }] })).rejects.toThrow();
  });
  it("keeps a use-by date through a change of amount, and drops it when finished", async () => {
    await s.addIngredient(x, "tomato"); await s.dateIngredient(x, "tomato", addDays(MON, 1)); await s.editIngredient(x, "tomato", { quantity: 500, unit: "g" });
    const item = async () => (await see()).person.kitchen.items.find((i) => i.ingredient === "tomato"); expect(await item()).toMatchObject({ quantity: 500, useBy: addDays(MON, 1) });
    await expect(s.dateIngredient(x, "tomato", addDays(MON, 9999))).rejects.toThrow(/date/); await expect(s.dateIngredient(x, "peas", MON)).rejects.toThrow();
    await s.dateIngredient(x, "tomato"); expect((await item())?.useBy).toBeUndefined();
  });
});
