import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DISHES, drawAny, drawDabba, drawDish, showsIn } from "../src/art/dishes.ts";
import { loadAllRecipes } from "../src/catalogue.ts";

/** The drawings stand in for photos, so they must be true to the recipe: someone avoiding egg must never see egg on a dish without it. */
const recipes = loadAllRecipes();
const file = (name: string) => readFileSync(`public/dishes/${name}.svg`, "utf8").replaceAll("\r", "");

describe("dish drawings", () => {
  it.each(recipes.map((r) => [r.id, r] as const))("%s has a drawing that shows only what is in it", (id, r) => {
    expect(Object.hasOwn(DISHES, id), "a drawing in src/art/dishes.ts").toBe(true);
    const inside = new Set(r.ingredients.map((i) => i.ingredient));
    expect(showsIn(id).length).toBeGreaterThan(0);
    expect(showsIn(id).filter((i) => !inside.has(i)), "ingredients the recipe does not have").toEqual([]);
  });
  it("has no drawing without a recipe", () => { const ids = new Set(recipes.map((r) => r.id)); expect(Object.keys(DISHES).filter((id) => !ids.has(id))).toEqual([]); });
  it("has up-to-date files (if this fails: npm run art)", () => {
    expect(readdirSync("public/dishes").sort()).toEqual([...Object.keys(DISHES), "_any", "_dabba"].map((n) => `${n}.svg`).sort());
    for (const id of Object.keys(DISHES)) expect(file(id) === drawDish(id), id).toBe(true);
    expect(file("_any") === drawAny() && file("_dabba") === drawDabba()).toBe(true);
  });
  it("stays light enough for a slow phone", () => { for (const f of readdirSync("public/dishes")) expect(readFileSync(`public/dishes/${f}`).length, f).toBeLessThan(24_000); });
});
