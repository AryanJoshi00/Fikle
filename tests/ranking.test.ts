import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildHome, mealForHour, surpriseMe, type Clock } from "../src/domain/home.ts";
import { resetLearning, settleFavourites, tastesSchema } from "../src/domain/person.ts";
import { rank, reasonFor, signals, suggestible } from "../src/domain/ranking.ts";
import { assess } from "../src/domain/safety.ts";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes } from "../src/catalogue.ts";
import { allergicTo, catalogue, DAY, have, mk, person, profile } from "./helpers.ts";

const NOW = Date.UTC(2026, 11, 24, 14);
const clock = (hour = 19, over: Partial<Clock> = {}): Clock => ({ now: NOW, day: "2026-12-24", hour, ...over });
const scoreOf = (r: ReturnType<typeof mk>, p: ReturnType<typeof person>, others: ReturnType<typeof mk>[] = []) =>
  rank([r], p, catalogue([r, ...others]))[0]!;

describe("ranking points", () => {
  const plain = mk("plain", ["tomato", "peas"]);
  it.each([
    ["nothing known", {}, 0, "Fits your profile"],
    ["half at home", { kitchen: have("tomato") }, 17.5, "Uses 1 ingredient you have"],
    ["all at home", { kitchen: have("tomato", "peas") }, 35, "Uses 2 ingredients you have"],
    ["liked cuisine", { tastes: { cuisines: { Thai: "like" } } }, 15, "Because you like Thai food"],
    ["cuisine to explore", { tastes: { cuisines: { Thai: "explore" } } }, 8, "You wanted to explore Thai food"],
    ["cuisine to show less", { tastes: { cuisines: { Thai: "show_less" } } }, -20, "Fits your profile"],
    ["one favourite", { tastes: { favourites: ["peas", "corn"] } }, 5, "Has green peas, one of your favourites"],
    ["one to show less", { tastes: { showLess: ["peas"] } }, -10, "Fits your profile"],
    ["difficulty", { tastes: { difficulty: "medium" } }, 5, "Your preferred difficulty"],
    ["style", { tastes: { style: "everyday" } }, 5, "Good for everyday cooking"],
    ["loved", { activity: { ratings: { plain: "loved" as const } } }, 20, "You loved this"],
    ["liked", { activity: { ratings: { plain: "liked" as const } } }, 10, "You liked this"],
    ["okay", { activity: { ratings: { plain: "okay" as const } } }, 0, "Fits your profile"],
    ["not liked", { activity: { ratings: { plain: "not_liked" as const } } }, -25, "Fits your profile"],
  ])("%s", (_n, who, score, reason) => { expect(scoreOf(plain, person(who))).toMatchObject({ score, reason }); });

  it("limits favourites to 15 and 'show less' to -30", () => {
    const ids = ["tomato", "peas", "corn", "spinach"];
    const r = mk("r", ids);
    expect(scoreOf(r, person({ tastes: { favourites: ids } })).score).toBe(15);
    expect(scoreOf(r, person({ tastes: { showLess: ids } })).score).toBe(-30);
  });
  it("'show less' milk also covers paneer", () => {
    expect(scoreOf(mk("r", ["paneer"]), person({ tastes: { showLess: ["milk"] } })).score).toBe(-10);
  });
  it("adds points for the nutrition preference", () => {
    const r = mk("r", [["firm-tofu", 1000, "g", 1000]]);
    expect(scoreOf(r, person({ tastes: { nutrition: "high_protein" } }))).toMatchObject({ score: 8, reason: "High protein (estimate)" });
  });
  it("learns from similar recipes, within limits", () => {
    const similar = Array.from({ length: 9 }, (_, i) => mk(`s${i}`, ["corn"]));
    const other = mk("other", ["corn"], { cuisine: "Italian" });
    const rate = (n: number, x: "loved" | "liked" | "not_liked") => ({ activity: { ratings: Object.fromEntries(similar.slice(0, n).map((r) => [r.id, x])) } });
    expect(scoreOf(plain, person(rate(1, "loved")), similar)).toMatchObject({ score: 3, reason: "Similar to dishes you enjoy" });
    expect(scoreOf(plain, person(rate(2, "liked")), similar).score).toBe(2);
    expect(scoreOf(plain, person(rate(9, "loved")), similar).score).toBe(12);
    expect(scoreOf(plain, person(rate(9, "not_liked")), similar).score).toBe(-12);
    expect(scoreOf(plain, person({ activity: { saved: ["s1"], planned: ["s1", "s2"] } }), similar).score).toBe(2);
    expect(scoreOf(plain, person({ activity: { ratings: { other: "loved" } } }), [other]).score).toBe(0);
  });
  it("treats Indian regions as different cuisines", () => {
    const g = mk("g", ["tomato"], { cuisine: "Indian", region: "Gujarat" }), b = mk("b", ["peas"], { cuisine: "Indian", region: "Bengal" });
    expect(scoreOf(g, person({ activity: { ratings: { b: "loved" } } }), [b]).score).toBe(0);
    expect(scoreOf(g, person({ tastes: { cuisines: { Indian: "show_less", Gujarat: "like" } } }))).toMatchObject({ score: 15, reason: "Because you like Gujarati food" });
    expect(scoreOf(b, person({ tastes: { cuisines: { Indian: "like" } } })).reason).toBe("Because you like Indian food");
  });
  it("explains with the largest positive signal", () => {
    expect(reasonFor([{ points: 5, reason: "a" }, { points: 9, reason: "b" }, { points: -20 }])).toBe("b");
  });
  it("breaks ties by fewest missing, then least recently shown", () => {
    const a = mk("a", ["tomato", "peas", "corn"]), b = mk("b", ["tomato", "peas"]), c = mk("c", ["spinach", "corn"]);
    const ids = (p = person()) => rank([a, b, c], p, catalogue([a, b, c])).map((x) => x.recipe.id);
    expect(ids()).toEqual(["b", "c", "a"]);
    expect(ids(person({ activity: { lastShown: { b: 5, c: 1 } } }))).toEqual(["c", "b", "a"]);
    expect(ids(person({ activity: { lastShown: { b: 5 } } }))).toEqual(["c", "b", "a"]);
  });
  it("never uses cooking time", () => {
    const slow = mk("plain", ["tomato", "peas"], { minutes: { prep: 90, cook: 300, waiting: 900 }, startAhead: "Soak it" });
    expect(signals(slow, scoreOf(slow, person()).match, person(), catalogue([slow]))).toEqual([]);
  });
});

describe("profile choices", () => {
  it("hides a cuisine from suggestions but not from Discover", () => {
    const c = catalogue([mk("t", ["tomato"]), mk("g", ["tomato"], { cuisine: "Indian", region: "Gujarat" }), mk("b", ["tomato"], { cuisine: "Indian", region: "Bengal" })]);
    const p = person({ tastes: { cuisines: { Thai: "hide", Indian: "hide", Gujarat: "like" } } });
    for (const s of ["home", "kitchen", "surprise", "plan_suggestions"] as const) expect(suggestible(p, c, s).map((r) => r.id)).toEqual(["g"]);
    expect(suggestible(p, c, "discover")).toHaveLength(3);
  });
  it("lets an exclusion beat a favourite and reports it", () => {
    const r = settleFavourites(tastesSchema.parse({ favourites: ["paneer", "peas"] }), profile({ diet: { pattern: "vegan" } }), ingredients);
    expect(r).toMatchObject({ clashes: ["paneer"], tastes: { favourites: ["peas"] } });
  });
  it("resets learning without losing saved or planned recipes", () => {
    const a = person({ activity: { saved: ["a"], planned: ["b"], ratings: { a: "loved" }, neverRecommend: ["c"], cooked: { a: 1 }, tooSpicy: ["a"], notNow: { d: 1 } } }).activity;
    expect(resetLearning(a)).toEqual({ ratings: {}, tooSpicy: [], neverRecommend: [], notNow: {}, cooked: {}, saved: ["a"], planned: ["b"], lastShown: {} });
  });
});

const many = (n: number, over: (i: number) => Record<string, unknown> = () => ({})) => Array.from({ length: n }, (_, i) => mk(`r${String(i).padStart(2, "0")}`, ["tomato", "peas"], over(i)));
const shown = (h: ReturnType<typeof buildHome>) => [...(h.lead ? [h.lead] : []), ...h.collections.flatMap((c) => c.recipes)].map((x) => x.recipe.id);

describe("Home", () => {
  it.each([[0, "breakfast"], [10, "breakfast"], [11, "lunch"], [15, "lunch"], [16, "dinner"], [23, "dinner"]] as const)("at %i:00 suggests %s", (h, m) => { expect(mealForHour(h)).toBe(m); });
  it("shows at most one snack or dessert in a collection, so meals are not crowded out (HOM-10)", () => {
    const sweet = many(8).map((r, i) => ({ ...r, id: `a${i}`, dishType: i % 2 ? "dessert" as const : "snack" as const })), meals = many(8).map((r, i) => ({ ...r, id: `z${i}` }));
    const h = buildHome(person(), catalogue([...sweet, ...meals]), clock());
    expect(h.lead!.recipe.id).toMatch(/^z/); expect(h.collections.length).toBeGreaterThan(0);
    for (const k of h.collections) expect(k.recipes.filter((x) => x.recipe.id.startsWith("a")).length, k.title).toBeLessThanOrEqual(1);
    const real = buildHome(person(), catalogue(loadAllRecipes()), clock());
    for (const k of real.collections) expect(k.recipes.filter((x) => ["dessert", "snack"].includes(x.recipe.dishType)).length, k.title).toBeLessThanOrEqual(1);
  });
  it("leads with something that can be the meal, not a roti or a side on its own (HOM-02)", () => {
    const all = [["roti", "bread_or_rice", "dinner"], ["raita", "side", "dinner"], ["halwa", "dessert", "breakfast"], ["thepla", "bread_or_rice", "breakfast"], ["zz-curry", "main", "dinner"], ["zz-rice", "side", "lunch"]] as const;
    const rs = all.map(([id, dishType, meal]) => mk(id, ["rice"], { dishType, meals: [meal] })), at = (list: typeof rs, h: number) => buildHome(person(), catalogue(list), clock(h)).lead!.recipe.id;
    expect([at(rs, 8), at(rs, 12), at(rs, 20)]).toEqual(["thepla", "zz-rice", "zz-curry"]); // lunch has nothing better than a side
    expect(["roti", "raita"]).toContain(at(rs.filter((r) => r.id !== "zz-curry"), 20));
  });
  it("leads with a recipe for the time of day, or the best one overall", () => {
    const c = catalogue([...many(6), mk("idli", ["rice"], { meals: ["breakfast"] })]);
    expect(buildHome(person(), c, clock(8)).lead!.recipe.id).toBe("idli");
    expect(buildHome(person(), catalogue(many(6)), clock(8)).lead!.recipe.id).toBe("r00");
  });
  it("shows each recipe once, at most 6 in a row and never a row of one", () => {
    const c = catalogue(many(30, (i) => ({ difficulty: i % 2 ? "easy" : "medium", ...(i % 3 ? {} : { cuisine: "Indian", region: "Kerala" }) })));
    const h = buildHome(person({ kitchen: have("tomato") }), c, clock());
    expect(new Set(shown(h)).size).toBe(shown(h).length);
    expect(h.collections.map((x) => x.id)).toEqual(["kitchen", "easy", "indian", "new"]);
    for (const x of h.collections) { expect(x.recipes.length).toBeGreaterThanOrEqual(2); expect(x.recipes.length).toBeLessThanOrEqual(6); }
    const one = buildHome(person(), catalogue(many(7, (i) => (i === 3 ? { difficulty: "easy" } : {}))), clock());
    expect(one.collections.map((x) => x.id)).not.toContain("easy");
  });
  it("puts 'Make it now' before 'Almost there'", () => {
    const c = catalogue([mk("a", ["tomato", "corn"], { cuisine: "Italian" }), mk("b", ["tomato"]), mk("c", ["tomato"]), ...many(5)]);
    const row = buildHome(person({ kitchen: have("tomato"), tastes: { cuisines: { Italian: "like" } } }), c, clock()).collections[0]!;
    const groups = row.recipes.map((x) => x.match.group);
    expect(groups).toEqual([...groups].sort().reverse());
  });
  it("shows one simple list when fewer than 5 recipes fit", () => {
    const h = buildHome(person(), catalogue(many(4)), clock());
    expect(h).toMatchObject({ lead: null, suggestReviewingPreferences: true, collections: [{ title: "Recipes that fit you" }] });
    expect(buildHome(person(), catalogue(many(5)), clock()).lead).not.toBeNull();
    expect(buildHome(person(), catalogue([]), clock()).collections).toEqual([]);
  });
  it("rests cooked and dismissed recipes for 7 days", () => {
    const c = catalogue(many(8));
    const p = (days: number) => person({ activity: { cooked: { r00: NOW - days * DAY }, notNow: { r01: NOW - days * DAY } } });
    expect(shown(buildHome(p(6.9), c, clock()))).not.toEqual(expect.arrayContaining(["r00"]));
    expect(buildHome(p(6.9), c, clock()).dayOrder.order).toHaveLength(6);
    expect(buildHome(p(7), c, clock()).dayOrder.order).toHaveLength(8);
  });
  it("brings back cooked before dismissed, oldest first, but never 'Never recommend'", () => {
    const c = catalogue(many(8));
    const p = person({ activity: { cooked: { r00: NOW - DAY, r01: NOW - 2 * DAY }, notNow: { r02: NOW - 5 * DAY, r03: NOW - DAY }, neverRecommend: ["r04"] } });
    expect(buildHome(p, c, clock()).dayOrder.order).toEqual(["r05", "r06", "r07", "r01", "r00"]);
    const fewer = person({ activity: { ...p.activity, neverRecommend: ["r04", "r05"] } });
    expect(buildHome(fewer, c, clock()).dayOrder.order).toEqual(["r06", "r07", "r01", "r00", "r02"]);
  });
  it("keeps its order all day, then refreshes the next day", () => {
    const c = catalogue(many(8));
    const first = buildHome(person(), c, clock(9)).dayOrder;
    const rated = person({ activity: { ratings: { r07: "loved" } } });
    expect(buildHome(rated, c, clock(20), first).dayOrder.order).toEqual(first.order);
    expect(buildHome(rated, c, clock(9, { day: "2026-12-25" }), first).dayOrder.order[0]).toBe("r07");
  });
  it("updates at once after an allergy change, hide or 'Not now'", () => {
    const c = catalogue([...many(8), mk("nutty", ["peanuts"])]);
    const first = buildHome(person(), c, clock()).dayOrder;
    expect(first.order).toContain("nutty");
    for (const p of [person({ safety: allergicTo(["peanut"]) }), person({ activity: { neverRecommend: ["nutty"] } }), person({ activity: { notNow: { nutty: NOW } } })]) {
      expect(buildHome(p, c, clock(), first).dayOrder.order).not.toContain("nutty");
    }
  });
  it("includes a liked cuisine and a new cuisine when they exist", () => {
    const base = many(8);
    const c = catalogue([...base, mk("pasta", ["corn"], { cuisine: "Italian" }), mk("taco", ["corn"], { cuisine: "Mexican" })]);
    // Italian and Thai were cooked before. "pasta" is ranked low because of its ingredients.
    const p = person({ tastes: { cuisines: { Italian: "like" }, showLess: ["corn"] }, kitchen: have("tomato", "peas"), activity: { cooked: { r00: 0, pasta: 0 } } });
    const ids = shown(buildHome(p, c, clock()));
    expect(ids).toContain("pasta");
    const q = person({ kitchen: have("tomato", "peas"), tastes: { showLess: ["corn"] }, activity: { cooked: { r00: 0, pasta: 0 } } });
    expect(shown(buildHome(q, c, clock()))).toContain("taco");
  });
});

describe("Surprise me", () => {
  const c = catalogue(many(10));
  it("picks only from the better half", () => {
    const p = person({ activity: { ratings: Object.fromEntries(["r05", "r06", "r07", "r08", "r09"].map((id) => [id, "loved"])) } });
    const picks = Array.from({ length: 20 }, (_, i) => surpriseMe(p, c, NOW, [], () => i / 20)!.pick.recipe.id);
    expect(new Set(picks)).toEqual(new Set(["r05", "r06", "r07", "r08", "r09"]));
  });
  it("does not repeat until everything has been shown", () => {
    const seen: string[] = [];
    for (let i = 0; i < 5; i++) { const s = surpriseMe(person(), c, NOW, seen, () => 0.99)!; expect(s.seenAll).toBe(false); expect(seen).not.toContain(s.pick.recipe.id); seen.push(s.pick.recipe.id); }
    expect(surpriseMe(person(), c, NOW, seen, () => 1)!.seenAll).toBe(true);
    for (let i = 0; i < 20; i++) expect(surpriseMe(person(), c, NOW, seen, () => i / 20)!.pick.recipe.id).not.toBe(seen.at(-1));
    expect(surpriseMe(person(), catalogue(many(1)), NOW, ["r00"])!.pick.recipe.id).toBe("r00");
  });
  it("skips recently cooked and dismissed recipes", () => {
    const p = person({ activity: { cooked: Object.fromEntries(many(9).map((r) => [r.id, NOW - DAY])), notNow: { r09: NOW } } });
    expect(surpriseMe(p, c, NOW)).toBeNull();
  });
});

describe("random people", () => {
  const pool = ["tomato", "peas", "paneer", "peanuts", "chicken", "egg", "atta", "corn", "firm-tofu", "prawns", "garlic", "mozzarella"];
  const rs = pool.flatMap((a, i) => pool.slice(i + 1).map((b, j) => mk(`${a}-${b}`, [a, b], { cuisine: j % 2 ? "Italian" : "Thai", difficulty: j % 3 ? "easy" : "medium", equipment: [{ needs: j % 5 ? "stove" : "oven" }] })));
  const c = catalogue(rs);
  it("never see a blocked, hidden or repeated recipe in any suggestion", async () => {
    await fc.assert(fc.property(
      fc.subarray(["milk", "peanut", "egg", "wheat_gluten", "soy", "crustacean"]), fc.constantFrom("vegan", "vegetarian", "eggetarian", "non_vegetarian"),
      fc.subarray(pool), fc.subarray(rs.map((r) => r.id), { maxLength: 10 }), fc.integer({ min: 0, max: 23 }),
      (allergens, pattern, home, never, hour) => {
        const safety = profile({ diet: { pattern }, equipment: ["stove"], allergies: allergens.length ? { answer: "some", allergens, ingredients: [] } : { answer: "none" } });
        const p = person({ safety, kitchen: have(...home), activity: { neverRecommend: never } });
        const ids = shown(buildHome(p, c, clock(hour)));
        const s = surpriseMe(p, c, NOW);
        for (const id of [...ids, ...(s ? [s.pick.recipe.id] : [])]) {
          expect(assess(rs.find((r) => r.id === id)!, safety, ingredients).status).toBe("eligible");
          expect(never).not.toContain(id);
        }
        expect(new Set(ids).size).toBe(ids.length);
      },
    ), { numRuns: 300 });
  });
});
