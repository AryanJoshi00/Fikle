import { describe, expect, it } from "vitest";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes, nutritionTable, publishedRecipes } from "../src/catalogue.ts";
import { estimateNutrition, nutritionTags } from "../src/domain/nutrition.ts";
import { allergenFingerprint, publishingProblems, readRecipe } from "../src/domain/recipe.ts";

const recipes = loadAllRecipes();
const table = nutritionTable();

describe.each(recipes.map((r) => [r.id, r] as const))("%s", (_id, r) => {
  it("has sources from at least 3 different websites", () => {
    expect(new Set(r.record.sources.map((s) => new URL(s.url).hostname)).size).toBeGreaterThanOrEqual(3);
  });
  it("does not repeat ingredient amounts in the steps (RCP-06)", () => {
    for (const s of r.method) expect(s).not.toMatch(/\d\s*(g|kg|ml|l|tsp|tbsp|cups?|teaspoons?|tablespoons?)\b/i);
  });
  it("has at most 8 steps if marked easy", () => {
    if (r.difficulty === "easy") expect(r.method.length).toBeLessThanOrEqual(8);
  });
  it("mentions every essential ingredient that is not a basic", () => {
    const text = r.method.join(" ").toLowerCase();
    for (const l of r.ingredients.filter((x) => x.role === "essential")) {
      const i = ingredients.get(l.ingredient)!;
      if (i.kind === "basic") continue;
      const words = [i.name, ...i.aliases].flatMap((n) => n.toLowerCase().split(/\s+/)).filter((w) => w.length > 3);
      expect(words.some((w) => text.includes(w.replace(/s$/, ""))), l.ingredient).toBe(true);
    }
  });
  it("has nutrition whose calories match its protein, carbohydrate and fat", () => {
    const n = estimateNutrition(r, table).perServing;
    const fromMacros = 4 * n.protein + 4 * n.carbohydrate + 9 * n.fat;
    expect(Math.abs(fromMacros - n.calories) / n.calories).toBeLessThan(0.15);
  });
  it("warns about kidney beans", () => {
    if (r.ingredients.some((l) => l.ingredient === "rajma")) {
      expect(r.safetyNotes.join(" ")).toMatch(/boil them hard for at least 10 minutes/);
      expect(r.method.join(" ")).toMatch(/boil hard for 10 minutes/);
    }
  });
});

describe("drafts and publishing", () => {
  it("keeps every draft away from testers", () => {
    expect(publishedRecipes()).toEqual([]);
  });
  const ready = () => {
    const r = structuredClone(recipes.find((x) => x.id === "kanda-poha")!);
    r.status = "published";
    r.photo = { file: "a.jpg", description: "A bowl of poha", rights: "Own photo" };
    r.record = { ...r.record, cookedOn: "2026-12-25", allergenReviewer: "Someone else", reviewedOn: "2026-12-26", reviewedVersion: allergenFingerprint(r, ingredients) };
    return r;
  };
  it("accepts a finished recipe", () => { expect(readRecipe(ready(), ingredients).status).toBe("published"); });
  it("refuses to publish without cooking, review or a photo", () => {
    expect(() => readRecipe({ ...ready(), photo: null }, ingredients)).toThrow(/No photo/);
    for (const k of ["cookedOn", "allergenReviewer", "reviewedOn"]) {
      const r = ready();
      expect(() => readRecipe({ ...r, record: { ...r.record, [k]: null } }, ingredients)).toThrow(/cannot be published/);
    }
    const r = ready();
    expect(() => readRecipe({ ...r, record: { ...r.record, allergenReviewer: r.record.author } }, ingredients)).toThrow(/must not be the author/);
  });
  it("needs a new allergen check when an ingredient, a substitute or what we know about one changes", () => {
    const r = ready(), line = r.ingredients.findIndex((l) => l.ingredient !== r.mainIngredient);
    const swapped = structuredClone(r); swapped.ingredients[line]!.ingredient = "paneer";
    const extra = structuredClone(r); extra.ingredients[line]!.substitutes.push({ ingredient: "cashews", quantity: 1, unit: "g", grams: 1, effect: "Nutty" });
    for (const x of [swapped, extra]) expect(() => readRecipe(x, ingredients)).toThrow(/needs checking again/);
    const amount = structuredClone(r); amount.ingredients[line]!.grams += 5; amount.method.push("Serve.");
    expect(readRecipe(amount, ingredients).status).toBe("published");
  });
  it("lists what each draft still needs", () => {
    for (const r of recipes) expect(publishingProblems(r, ingredients).length).toBeGreaterThanOrEqual(3);
  });
  it("rejects unknown ingredients and misspelt fields", () => {
    const r = ready();
    expect(() => readRecipe({ ...r, mainIngredient: "zzz" }, ingredients)).toThrow(/unknown ingredient/);
    expect(() => readRecipe({ ...r, alergens: [] }, ingredients)).toThrow();
  });
});

describe("nutrition", () => {
  it("names missing data instead of guessing", () => {
    const n = estimateNutrition(recipes.find((r) => r.id === "methi-thepla")!, table);
    expect(n.notCounted).toContain("methi-leaves");
    expect(n.reliable).toBe(false);
  });
});

describe("nutrition tags (PRD 12.3)", () => {
  const tags = (calories: number, protein: number, carbohydrate: number, fibre: number, reliable = true) =>
    nutritionTags({ perServing: { calories, protein, carbohydrate, fat: 0, fibre }, notCounted: [], approximations: [], reliable });
  it.each([
    [[700, 20, 50, 0], ["high_protein"]], [[700, 19, 50, 0], []], [[700, 0, 50, 8], ["high_fibre"]], [[700, 0, 50, 7], []],
    [[400, 0, 50, 0], ["lower_calorie"]], [[405, 0, 50, 0], []], [[700, 0, 30, 0], ["lower_carbohydrate"]], [[700, 0, 31, 0], []],
    [[600, 15, 50, 6], ["balanced"]], [[605, 15, 50, 6], []], [[600, 14, 50, 6], []], [[600, 15, 50, 5], []],
  ] as [[number, number, number, number], string[]][])("%j gives %j", (n, want) => { expect(tags(...n)).toEqual(want); });
  it("gives no tags to incomplete estimates", () => { expect(tags(300, 30, 10, 10, false)).toEqual([]); });
});
