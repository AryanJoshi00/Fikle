import { readFileSync, readdirSync } from "node:fs";
import { parse } from "yaml";
import { ingredients } from "../data/ingredients.ts";
import { readRecipe, type Recipe } from "./domain/recipe.ts";
import type { NutritionTable } from "./domain/nutrition.ts";

const root = new URL("../data/", import.meta.url);

/** Loads and checks every recipe. One bad file stops the load instead of being skipped. */
export function loadAllRecipes(): Recipe[] {
  const dir = new URL("recipes/", root);
  const recipes = readdirSync(dir).filter((f) => f.endsWith(".yaml")).sort().map((f) => {
    const r = readRecipe(parse(readFileSync(new URL(f, dir), "utf8")), ingredients);
    if (`${r.id}.yaml` !== f) throw new Error(`${f}: file name must match id ${r.id}`);
    return r;
  });
  return recipes;
}

/** The only recipes testers may see. Drafts are never included. */
export const publishedRecipes = (): Recipe[] => loadAllRecipes().filter((r) => r.status === "published");

export const nutritionTable = (): NutritionTable =>
  JSON.parse(readFileSync(new URL("nutrition/usda.json", root), "utf8")) as NutritionTable;
