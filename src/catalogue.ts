import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { ingredients } from "../data/ingredients.ts";
import { checkPairings, readRecipe, type Recipe } from "./domain/recipe.ts";
import type { NutritionTable } from "./domain/nutrition.ts";

/** Read from the project folder, which is where the app, scripts and tests all start. */
const root = join(process.cwd(), "data");

/** Loads and checks every recipe. One bad file stops the load instead of being skipped. */
export function loadAllRecipes(): Recipe[] {
  const dir = join(root, "recipes");
  const recipes = readdirSync(dir).filter((f) => f.endsWith(".yaml")).sort().map((f) => {
    const r = readRecipe(parse(readFileSync(join(dir, f), "utf8")), ingredients);
    if (`${r.id}.yaml` !== f) throw new Error(`${f}: file name must match id ${r.id}`);
    return r;
  });
  checkPairings(recipes);
  return recipes;
}

/** The only recipes testers may see. Drafts are never included. */
export const publishedRecipes = (): Recipe[] => loadAllRecipes().filter((r) => r.status === "published");

export const nutritionTable = (): NutritionTable =>
  JSON.parse(readFileSync(join(root, "nutrition", "usda.json"), "utf8")) as NutritionTable;
