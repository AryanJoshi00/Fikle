import { describe, expect, it } from "vitest";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes, nutritionTable, publishedRecipes } from "../src/catalogue.ts";
import { estimateNutrition } from "../src/domain/nutrition.ts";
import { publishingProblems, readRecipe } from "../src/domain/recipe.ts";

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
    r.record = { ...r.record, cookedOn: "2026-12-25", allergenReviewer: "Someone else", reviewedOn: "2026-12-26" };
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
