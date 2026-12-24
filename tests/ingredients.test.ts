import { describe, expect, it } from "vitest";
import { ingredients, INGREDIENT_ROWS } from "../data/ingredients.ts";
import { IngredientList, normalise, type IngredientInput } from "../src/domain/ingredients.ts";
import { ALLERGENS, type Allergen, type Trait } from "../src/domain/vocabulary.ts";

/** Written by hand from PRD 6.3 and general food knowledge, not copied from the data file. */
const HIDDEN_ALLERGENS: [string, Allergen, "contains" | "may_contain"][] = [
  ["hing", "wheat_gluten", "may_contain"],
  ...["ghee", "khoya", "paneer", "curd", "butter", "cream", "buttermilk", "mozzarella", "feta", "parmesan"]
    .map((i): [string, Allergen, "contains"] => [i, "milk", "contains"]),
  ...["sooji", "maida", "atta", "dalia", "seviyan", "pasta", "bread", "breadcrumbs", "hakka-noodles", "pita-bread", "wheat-tortilla", "light-soy-sauce", "dark-soy-sauce", "vegetarian-oyster-sauce"]
    .map((i): [string, Allergen, "contains"] => [i, "wheat_gluten", "contains"]),
  ...["light-soy-sauce", "tamari", "miso", "firm-tofu", "soybean-oil"].map((i): [string, Allergen, "contains"] => [i, "soy", "contains"]),
  ["egg-noodles", "egg", "contains"], ["hakka-noodles", "egg", "may_contain"],
  ["mustard-oil", "mustard", "contains"], ["sambar-powder", "mustard", "may_contain"],
  ["tahini", "sesame", "contains"], ["sesame-oil", "sesame", "contains"],
  ["peanut-oil", "peanut", "contains"], ["fish-sauce", "fish", "contains"],
  ["worcestershire-sauce", "fish", "contains"], ["green-curry-paste", "crustacean", "may_contain"],
  ["oyster-sauce", "mollusc", "contains"], ["prawns", "crustacean", "contains"],
  ["cashews", "tree_nut", "contains"], ["pine-nuts", "tree_nut", "contains"],
  ["white-wine", "sulphite", "contains"], ["raisins", "sulphite", "may_contain"],
];

const FOOD_GROUPS: [string, Trait][] = [
  ["parmesan", "gelatine"], ["ghee", "dairy"], ["paneer", "dairy"], ["fish-sauce", "fish"],
  ["oyster-sauce", "seafood"], ["egg-noodles", "egg"], ["gelatine", "meat"], ["sabudana", "other_root"],
  ["spring-onion", "onion"], ["shallot", "onion"], ["leek", "onion"], ["yam", "other_root"],
  ["taro", "other_root"], ["vegetable-stock", "onion"], ["vegetarian-oyster-sauce", "mushroom"], ["mirin", "alcohol"],
];

describe("ingredient list", () => {
  it.each(HIDDEN_ALLERGENS)("%s: %s is %s", (id, allergen, status) => {
    expect(ingredients.get(id)?.allergens.get(allergen)).toBe(status);
  });
  it.each(FOOD_GROUPS)("%s counts as %s", (id, trait) => {
    expect(ingredients.get(id)?.allTraits.has(trait)).toBe(true);
  });
  it("keeps allergens, food groups and possible contents consistent", () => {
    const pairs: [Allergen, Trait][] = [["milk", "dairy"], ["egg", "egg"], ["fish", "fish"], ["crustacean", "seafood"], ["mollusc", "seafood"]];
    for (const i of ingredients.all()) {
      for (const [a, t] of pairs) {
        // Eggless noodles only risk egg from the factory, so vegetarians still see them.
        if (i.id !== "eggless-noodles" && i.allergens.get(a) !== "not_listed") expect(i.allTraits.has(t), `${i.id}: ${a}`).toBe(true);
      }
      if (i.allTraits.has("dairy")) expect(i.allergens.get("milk"), i.id).not.toBe("not_listed");
      if (i.allTraits.has("egg")) expect(i.allergens.get("egg"), i.id).not.toBe("not_listed");
      for (const id of i.possibleSources) {
        const p = ingredients.get(id)!;
        for (const t of p.certainTraits) expect(i.allTraits.has(t), `${i.id} may include ${id}: ${t}`).toBe(true);
        for (const [a, s] of p.allergens) if (s !== "not_listed") expect(i.allergens.get(a), `${i.id} may include ${id}: ${a}`).not.toBe("not_listed");
      }
    }
  });
  it("keeps names in Hindi and Gujarati apart", () => {
    expect(normalise("पनीर")).not.toBe(normalise("टमाटर"));
    expect(normalise("  Crème-Fraîche! ")).toBe("creme fraiche");
  });
  it("gives every ingredient a status for every allergen", () => {
    for (const i of ingredients.all()) expect([...i.allergens.keys()]).toEqual([...ALLERGENS]);
  });
  it("finds other names, whatever the capitals or punctuation", () => {
    for (const n of ["brinjal", "Eggplant", "AUBERGINE", " baingan "]) expect(ingredients.findByName(n)?.id).toBe("brinjal");
    expect(ingredients.findByName("curry-leaves")?.id).toBe("curry-leaves");
  });
  it("does not guess unknown names", () => {
    expect(ingredients.findByName("kiwi")).toBeUndefined();
    expect(ingredients.findByName("")).toBeUndefined();
  });
  it("rejects duplicate names, missing sources and loops", () => {
    const base = INGREDIENT_ROWS.find((r) => r.id === "rice")!;
    const row = (x: Partial<IngredientInput>): IngredientInput => ({ ...base, aliases: [], ...x });
    expect(() => new IngredientList([row({ id: "a", name: "A" }), row({ id: "b", name: "a" })])).toThrow(/names both/);
    expect(() => new IngredientList([row({ id: "a", name: "A", madeFrom: ["zzz"] })])).toThrow(/unknown ingredient/);
    expect(() => new IngredientList([row({ id: "a", name: "A", madeFrom: ["b"] }), row({ id: "b", name: "B", madeFrom: ["a"] })])).toThrow(/Circular/);
  });
});
