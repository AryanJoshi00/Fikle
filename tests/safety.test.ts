import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ingredients, INGREDIENT_ROWS } from "../data/ingredients.ts";
import { loadAllRecipes } from "../src/catalogue.ts";
import { IngredientList } from "../src/domain/ingredients.ts";
import { readSafetyProfile, searchAllergy } from "../src/domain/profile.ts";
import { allergyNotice, allowedSubstitutes, allowedVideos, assess, equipmentNote, mayAppear, type Surface } from "../src/domain/safety.ts";
import { ALLERGENS, CUSTOM_GROUPS, DIET_EXCLUSIONS, JAIN_SUGGESTED, TRAITS, type Allergen, type Trait } from "../src/domain/vocabulary.ts";
import { allergicTo, dish, openProfile, profile } from "./helpers.ts";

const recipes = loadAllRecipes();
const recipe = (id: string) => recipes.find((r) => r.id === id)!;
const jain = (exclusions: object[] = JAIN_SUGGESTED.map((trait) => ({ trait }))) => ({ pattern: "jain", confirmed: true, exclusions });
const statusOf = (ids: string[], p = profile()) => assess(dish(ids), p, ingredients).status;

/** Expected answers written by hand for each real recipe. */
const EXPECTED: Record<string, { allergens: Allergen[]; diets: string[]; jain: boolean }> = {
  "kanda-poha": { allergens: ["peanut", "mustard"], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: false },
  "methi-thepla": { allergens: ["milk", "wheat_gluten"], diets: ["vegetarian", "eggetarian", "pescatarian", "non_vegetarian"], jain: true },
  "rajma-chawal": { allergens: [], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: false },
  "macher-jhol": { allergens: ["fish", "mustard"], diets: ["pescatarian", "non_vegetarian"], jain: false },
  "thai-basil-tofu": { allergens: ["soy", "wheat_gluten"], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: false },
  "vegetable-upma": { allergens: ["wheat_gluten", "mustard"], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: true },
  "moong-dal-chilla": { allergens: [], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: true },
  "khaman-dhokla": { allergens: ["wheat_gluten", "mustard"], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: true },
  "pesarattu": { allergens: [], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: true },
  "masala-omelette": { allergens: ["egg"], diets: ["eggetarian", "pescatarian", "non_vegetarian"], jain: false },
  "gujarati-dal": { allergens: ["milk", "mustard"], diets: ["vegetarian", "eggetarian", "pescatarian", "non_vegetarian"], jain: true },
  "dal-tadka": { allergens: ["milk"], diets: ["vegetarian", "eggetarian", "pescatarian", "non_vegetarian"], jain: false },
  "chole": { allergens: [], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: false },
  "moong-dal-khichdi": { allergens: ["milk"], diets: ["vegetarian", "eggetarian", "pescatarian", "non_vegetarian"], jain: true },
  "lemon-rice": { allergens: ["peanut", "mustard"], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: true },
  "sambar": { allergens: ["wheat_gluten", "mustard"], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: true },
  "gujarati-kadhi": { allergens: ["milk", "mustard"], diets: ["vegetarian", "eggetarian", "pescatarian", "non_vegetarian"], jain: true },
  "paneer-bhurji": { allergens: ["milk"], diets: ["vegetarian", "eggetarian", "pescatarian", "non_vegetarian"], jain: false },
  "palak-paneer": { allergens: ["milk"], diets: ["vegetarian", "eggetarian", "pescatarian", "non_vegetarian"], jain: false },
  "paneer-makhani-jain": { allergens: ["milk", "tree_nut"], diets: ["vegetarian", "eggetarian", "pescatarian", "non_vegetarian"], jain: true },
  "baingan-bharta": { allergens: [], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: false },
  "bhindi-sabzi": { allergens: [], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: true },
  "gatte-ki-sabzi": { allergens: ["milk"], diets: ["vegetarian", "eggetarian", "pescatarian", "non_vegetarian"], jain: true },
  "cabbage-thoran": { allergens: ["mustard"], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: true },
  "egg-curry": { allergens: ["egg"], diets: ["eggetarian", "pescatarian", "non_vegetarian"], jain: false },
  "chicken-curry": { allergens: ["milk"], diets: ["non_vegetarian"], jain: false },
  "meen-moilee": { allergens: ["fish", "mustard"], diets: ["pescatarian", "non_vegetarian"], jain: false },
  "pasta-arrabbiata": { allergens: ["wheat_gluten"], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: false },
  "mushroom-risotto": { allergens: ["milk", "wheat_gluten", "soy", "mustard"], diets: ["vegetarian", "eggetarian", "pescatarian", "non_vegetarian"], jain: false },
  "black-bean-tacos": { allergens: ["wheat_gluten"], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: false },
  "falafel-bowl": { allergens: ["sesame"], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: false },
  "minestrone": { allergens: ["wheat_gluten", "milk", "soy", "mustard"], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: false },
  "veg-hakka-noodles": { allergens: ["wheat_gluten", "egg", "soy"], diets: ["vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian"], jain: false },
  "shakshuka": { allergens: ["egg"], diets: ["eggetarian", "pescatarian", "non_vegetarian"], jain: false },
  "egg-fried-rice": { allergens: ["egg", "soy", "wheat_gluten"], diets: ["eggetarian", "pescatarian", "non_vegetarian"], jain: false },
  "thai-green-chicken-curry": { allergens: ["fish", "crustacean"], diets: ["non_vegetarian"], jain: false },
  "chicken-burrito-bowl": { allergens: [], diets: ["non_vegetarian"], jain: false },
  "chicken-teriyaki-bowl": { allergens: ["soy", "wheat_gluten"], diets: ["non_vegetarian"], jain: false },
  "baked-lemon-fish": { allergens: ["fish"], diets: ["pescatarian", "non_vegetarian"], jain: false },
  "garlic-prawn-pasta": { allergens: ["wheat_gluten", "crustacean", "sulphite"], diets: ["pescatarian", "non_vegetarian"], jain: false },
};

describe("every recipe against every rule", () => {
  it("has expected answers for every recipe", () => {
    expect(recipes.map((r) => r.id).sort()).toEqual(Object.keys(EXPECTED).sort());
  });
  for (const [id, want] of Object.entries(EXPECTED)) {
    it.each(ALLERGENS)(`${id} with allergy: %s`, (a) => {
      expect(assess(recipe(id), allergicTo([a]), ingredients).status).toBe(want.allergens.includes(a) ? "blocked" : "eligible");
    });
    it.each(Object.keys(DIET_EXCLUSIONS))(`${id} with diet: %s`, (pattern) => {
      expect(assess(recipe(id), profile({ diet: { pattern } }), ingredients).status).toBe(want.diets.includes(pattern) ? "eligible" : "blocked");
    });
    it(`${id} with the suggested Jain exclusions`, () => {
      expect(assess(recipe(id), profile({ diet: jain() }), ingredients).status).toBe(want.jain ? "eligible" : "blocked");
    });
  }
});

describe("safety rules", () => {
  it("counts optional ingredients and garnishes", () => {
    for (const role of ["optional", "garnish"] as const) {
      const d = dish(["rice", "peanuts"]);
      d.ingredients[1]!.role = role;
      expect(assess(d, allergicTo(["peanut"]), ingredients).status).toBe("blocked");
    }
  });
  it("blocks 'may contain' and 'unknown' as well as 'contains'", () => {
    expect(statusOf(["hing"], allergicTo(["wheat_gluten"]))).toBe("blocked");
    const list = new IngredientList(INGREDIENT_ROWS.map((r) => (r.id === "poppy-seeds" ? { ...r, unknown: ["sesame" as const] } : r)));
    const a = assess(dish(["poppy-seeds"]), allergicTo(["sesame"]), list);
    expect(a.status).toBe("blocked");
    expect(a.blocks[0]!.message).toMatch(/can't confirm/);
  });
  it("blocks foods that only some brands make with an excluded food", () => {
    const a = assess(dish(["mozzarella"]), profile({ diet: { pattern: "vegetarian" } }), ingredients);
    expect(a.blocks[0]!.message).toBe("May contain gelatine or animal rennet (Mozzarella). Your diet settings exclude it.");
  });
  it("matches ingredient allergies in both directions", () => {
    expect(statusOf(["besan"], allergicTo([], ["chickpeas"]))).toBe("blocked");
    expect(statusOf(["chickpeas"], allergicTo([], ["besan"]))).toBe("blocked");
    expect(statusOf(["coconut-milk"], allergicTo([], ["coconut-oil"]))).toBe("blocked");
    expect(statusOf(["rice"], allergicTo([], ["besan"]))).toBe("eligible");
  });
  it("blocks vague 'may contain' foods for a specific allergy", () => {
    expect(statusOf(["green-curry-paste"], allergicTo([], ["prawns"]))).toBe("blocked");
  });
  it("matches never-eat foods in one direction only", () => {
    const p = (id: string) => profile({ neverEat: [{ ingredient: id }] });
    expect(statusOf(["milk"], p("paneer"))).toBe("eligible");
    expect(statusOf(["paneer"], p("milk"))).toBe("blocked");
  });
  it("applies only the Jain exclusions the person confirmed", () => {
    expect(statusOf(["potato"], profile({ diet: jain([{ trait: "onion" }]) }))).toBe("eligible");
    expect(statusOf(["spring-onion"], profile({ diet: jain([{ trait: "onion" }]) }))).toBe("blocked");
    expect(statusOf(["bhindi"], profile({ diet: jain([{ ingredient: "bhindi" }]) }))).toBe("blocked");
  });
  it("applies a Custom diet", () => {
    const p = profile({ diet: { pattern: "custom", exclude: ["alcohol"] } });
    expect(statusOf(["mirin"], p)).toBe("blocked");
    expect(statusOf(["chicken"], p)).toBe("eligible");
  });
  it("treats an unlisted ingredient as blocked for everyone", () => {
    expect(assess(dish(["mystery"]), profile(), ingredients)).toMatchObject({ status: "blocked", blocks: [{ kind: "incomplete_data" }] });
  });
  it("explains the exact reason and never promises safety", () => {
    const m = assess(recipe("kanda-poha"), allergicTo(["peanut"]), ingredients).blocks.map((b) => b.message);
    expect(m).toEqual(["Contains peanuts. You listed peanuts as an allergy."]);
    const p = allergicTo([...ALLERGENS]);
    const all = [...recipes.flatMap((r) => assess(r, p, ingredients).blocks.map((b) => b.message)), allergyNotice(p)!];
    for (const t of all) expect(t).not.toMatch(/\bsafe\b|allergen-free|guarantee/i);
  });
  it("shows the allergy notice only to people with allergies", () => {
    expect(allergyNotice(profile())).toBeUndefined();
    expect(allergyNotice(allergicTo(["egg"]))).toMatch(/check product labels/);
  });
  it("hides substitutes and videos that conflict", () => {
    const fish = recipe("macher-jhol").ingredients[0]!;
    expect(allowedSubstitutes(fish, profile(), ingredients)).toHaveLength(2);
    expect(allowedSubstitutes(fish, profile({ neverEat: [{ ingredient: "katla" }] }), ingredients).map((s) => s.ingredient)).toEqual(["white-fish"]);
    const video = (alsoUses: string[]) => ({ url: "https://example.com", title: "t", channel: "c", language: "Hindi", lastChecked: "2026-12-24", alsoUses });
    const d = dish(["rice"], { videos: [video(["garlic"]), video([])] });
    expect(allowedVideos(d, profile({ diet: jain() }), ingredients)).toHaveLength(1);
    expect(allowedVideos(d, profile(), ingredients)[0]!.note).toBe("Video also uses garlic");
  });
});

describe("damaged or unfinished profiles are refused", () => {
  const bad: [string, unknown][] = [
    ["nothing", undefined], ["empty", {}],
    ["allergy question unanswered", { ...openProfile, allergies: undefined }],
    ["'some' allergies but none chosen", { ...openProfile, allergies: { answer: "some", allergens: [], ingredients: [] } }],
    ["unrecognised allergen", { ...openProfile, allergies: { answer: "some", allergens: ["nutz"], ingredients: [] } }],
    ["unlisted ingredient allergy", { ...openProfile, allergies: { answer: "some", allergens: [], ingredients: ["kiwi"] } }],
    ["unlisted never-eat food", { ...openProfile, neverEat: [{ ingredient: "kiwi" }] }],
    ["Jain list not confirmed", { ...openProfile, diet: { pattern: "jain", confirmed: false, exclusions: [] } }],
    ["unexpected extra field", { ...openProfile, alergies: ["milk"] }],
  ];
  it.each(bad)("%s", (_n, input) => { expect(() => readSafetyProfile(input, ingredients)).toThrow(); });
  it("never pretends to recognise an unknown allergy", () => {
    expect(searchAllergy("kiwi", ingredients)).toEqual({ recognised: false, message: "We can't check recipes for this yet." });
    expect(searchAllergy("Groundnuts", ingredients)).toMatchObject({ recognised: true, ingredient: { id: "peanuts" } });
  });
});

describe("equipment and where recipes appear", () => {
  const suggested: Surface[] = ["home", "kitchen", "surprise", "plan_suggestions"];
  const searched: Surface[] = ["discover", "plan_search"];
  const rajma = recipe("rajma-chawal");
  it("keeps recipes needing missing equipment in search only, with a note", () => {
    const a = assess(rajma, profile({ equipment: ["stove"] }), ingredients);
    expect(a.status).toBe("needs_equipment");
    expect(equipmentNote(a)).toBe("Needs a pressure cooker");
    for (const s of suggested) expect(mayAppear(a, s)).toBe(false);
    for (const s of searched) expect(mayAppear(a, s)).toBe(true);
  });
  it("keeps them everywhere with a note when the question was skipped", () => {
    const a = assess(rajma, profile(), ingredients);
    expect(a.status).toBe("eligible");
    expect(equipmentNote(a)).toBe("Needs a pressure cooker");
  });
  it("accepts an alternative method only after it is tested", () => {
    const r = structuredClone(rajma);
    r.equipment.find((e) => e.alternative)!.alternative!.verified = true;
    expect(assess(r, profile({ equipment: ["stove"] }), ingredients).status).toBe("eligible");
  });
  it("lists blocked recipes nowhere", () => {
    const a = assess(recipe("kanda-poha"), allergicTo(["peanut"]), ingredients);
    for (const s of [...suggested, ...searched]) expect(mayAppear(a, s)).toBe(false);
  });
  it("keeps 'Never recommend' recipes in search only", () => {
    const a = assess(rajma, profile(), ingredients);
    for (const s of suggested) expect(mayAppear(a, s, true)).toBe(false);
    for (const s of searched) expect(mayAppear(a, s, true)).toBe(true);
  });
});

describe("random profiles and dishes", () => {
  /** A second, deliberately simple version of the rules that reads the raw rows. */
  const rows = new Map(INGREDIENT_ROWS.map((r) => [r.id, r]));
  const family = (id: string): string[] => [id, ...rows.get(id)!.madeFrom.flatMap(family)];
  const conflicts = (id: string, allergens: Allergen[], ids: string[], traits: Trait[], never: string[]) => {
    const fam = family(id);
    return fam.some((f) => {
      const r = rows.get(f)!;
      return [...r.contains, ...r.mayContain, ...r.unknown].some((a) => allergens.includes(a))
        || [...r.traits, ...r.mayTraits].some((t) => traits.includes(t)) || never.includes(f);
    }) || ids.some((x) => family(x).some((f) => fam.includes(f)));
  };
  const anyId = fc.constantFrom(...rows.keys());
  it("never lets a conflicting dish through", async () => {
    await fc.assert(fc.property(
      fc.uniqueArray(anyId, { minLength: 1, maxLength: 8 }),
      fc.subarray([...ALLERGENS]), fc.uniqueArray(anyId, { maxLength: 2 }),
      fc.subarray([...CUSTOM_GROUPS]), fc.subarray([...TRAITS], { maxLength: 4 }), fc.uniqueArray(anyId, { maxLength: 2 }),
      (ids, allergens, allergyIds, groups, traits, never) => {
        const p = profile({
          diet: { pattern: "custom", exclude: groups },
          allergies: allergens.length + allergyIds.length ? { answer: "some", allergens, ingredients: allergyIds } : { answer: "none" },
          neverEat: [...traits.map((trait) => ({ trait })), ...never.map((ingredient) => ({ ingredient }))],
        });
        const expected = ids.some((id) => conflicts(id, allergens, allergyIds, [...groups, ...traits], never));
        const got = assess(dish(ids), p, ingredients).status === "blocked";
        if (expected) expect(got).toBe(true);
        // Without single-ingredient allergies the two versions must agree exactly.
        else if (!allergyIds.length) expect(got).toBe(false);
      },
    ), { numRuns: 5000 });
  });
});
