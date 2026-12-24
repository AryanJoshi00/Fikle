import { describe, expect, it } from "vitest";
import { loadAllRecipes } from "../src/catalogue.ts";
import { activeFilters, search, slips, splitQuery, suggest } from "../src/domain/search.ts";
import { allergicTo, catalogue, mk, person, profile } from "./helpers.ts";

const c = catalogue([
  mk("baingan-bharta", ["brinjal", "tomato"], { name: "Baingan Bharta", cuisine: "Indian", region: "Punjab", difficulty: "easy" }),
  mk("egg-curry", ["egg", "onion"], { name: "Egg Curry", cuisine: "Indian", region: "Kerala" }),
  mk("dhokla", ["besan"], { name: "Khaman Dhokla", cuisine: "Indian", region: "Gujarat", difficulty: "easy", meals: ["breakfast"], equipment: [{ needs: "steamer" }] }),
  mk("arrabbiata", ["pasta", "tomato"], { name: "Pasta Arrabbiata", cuisine: "Italian" }),
  mk("satay", ["peanuts", "firm-tofu"], { name: "Tofu Satay", cuisine: "Thai" }),
  mk("fish", ["rohu", "potato"], { name: "Macher Jhol", cuisine: "Indian", region: "Bengal" }),
]);
const ids = (q: string, f = {}, p = person(), sort?: "a_to_z") => search(p, c, q, f, sort).results.map((r) => r.recipe.id).sort();

it("finds what an ingredient's name means, not other foods that share a word", () => {
  const real = catalogue(loadAllRecipes()), hits = (q: string) => search(person(), real, q).results.map((r) => r.recipe.id);
  expect(hits("paneer")).toHaveLength(3);
  expect(hits("paneer")).not.toContain("thai-basil-tofu"); // tofu is also called soya paneer
  expect(hits("curd")).not.toContain("thai-basil-tofu"); // and bean curd
  for (const q of ["tofu", "soya paneer", "Bean curd"]) expect(hits(q)).toEqual(["thai-basil-tofu"]);
  expect(hits("gram flour")).toContain("khaman-dhokla");
});
it("puts a recipe with the searched name before others that only use those ingredients (DIS-12)", () => {
  const real = catalogue(loadAllRecipes()), first = (q: string) => search(person(), real, q).results[0]!.recipe.id;
  for (const [q, id] of [["lemon rice", "lemon-rice"], ["egg curry", "egg-curry"], ["dal tadka", "dal-tadka"], ["fried rice", "egg-fried-rice"], ["chana masala", "chole"]] as const) expect(first(q)).toBe(id);
  expect(search(person(), real, "lemon rice", {}, "a_to_z").results.map((r) => r.recipe.name)).toEqual(search(person(), real, "lemon rice", {}, "a_to_z").results.map((r) => r.recipe.name).sort((a, b) => a.localeCompare(b, "en")));
});
describe("search", () => {
  it.each([
    ["brinjal", ["baingan-bharta"]], ["EGGPLANT", ["baingan-bharta"]], ["aubergine", ["baingan-bharta"]], ["baigan", ["baingan-bharta"]],
    ["egg", ["egg-curry"]], ["eggs", ["egg-curry"]], ["tomatoes", ["arrabbiata", "baingan-bharta"]], ["tamatar", ["arrabbiata", "baingan-bharta"]],
    ["punjabi", ["baingan-bharta"]], ["Gujarat", ["dhokla"]], ["indian", ["baingan-bharta", "dhokla", "egg-curry", "fish"]], ["italian tomato", ["arrabbiata"]],
    ["recipes with tofu", ["satay"]], ["dhokal", ["dhokla"]], ["arabiata", ["arrabbiata"]], ["dhok", ["dhokla"]], ["lady finger", []], ["zzzz", []],
  ])("%s", (q, want) => { expect(ids(q)).toEqual(want); });
  it("shows everything for an empty search", () => { expect(ids("  ")).toHaveLength(6); });
  it("finds nothing for symbols or words it cannot read, instead of everything", () => {
    for (const q of ["!!!", "पोहा", "ચા"]) expect(search(person(), c, q).nothingFound?.cause).toBe("search");
  });
  it.each([
    ["no onion", ["arrabbiata", "baingan-bharta", "dhokla", "fish", "satay"]], ["without egg or potato", ["arrabbiata", "baingan-bharta", "dhokla", "satay"]],
    ["gluten free", ["baingan-bharta", "dhokla", "egg-curry", "fish", "satay"]], ["nut-free tofu", []], ["tomato no brinjal", ["arrabbiata"]],
    ["fish without potato", []], ["no unicorn", []], ["no", ["arrabbiata", "baingan-bharta", "dhokla", "egg-curry", "fish", "satay"]],
  ])("leaves out what follows no, without or before free: %s", (q, want) => { expect(ids(q)).toEqual(want); });
  it.each([
    ["no onion garlic paneer", "paneer", ["onion", "garlic"]], ["no onion no garlic", "", ["onion", "garlic"]], ["no onion paneer", "paneer", ["onion"]],
    ["paneer without onion, or garlic", "paneer", ["onion", "garlic"]], ["noodles no soy sauce", "noodles", ["soy sauce"]], ["tree nut free curry", "curry", ["tree nut"]],
    ["dairy free dal without ghee", "dal", ["dairy", "ghee"]],
  ])("splits %s", (q, wanted, unwanted) => { expect(splitQuery(q, c)).toEqual({ wanted, unwanted }); });
  it("counts spelling slips", () => {
    expect([slips("dhokal", "dhokla"), slips("abc", "abc"), slips("", "ab"), slips("kitten", "sitting")]).toEqual([1, 0, 2, 3]);
  });
});

describe("filters", () => {
  it("widens within a group and narrows across groups", () => {
    expect(ids("", { cuisine: ["Punjab", "Gujarat"] })).toEqual(["baingan-bharta", "dhokla"]);
    expect(ids("", { cuisine: ["Indian"] })).toHaveLength(4);
    expect(ids("", { cuisine: ["Punjab", "Kerala"], difficulty: ["easy"] })).toEqual(["baingan-bharta"]);
    expect(ids("", { meal: ["breakfast"] })).toEqual(["dhokla"]);
    expect(ids("", { equipment: ["steamer"] })).toEqual(["dhokla"]);
    expect(ids("", { diet: [] })).toHaveLength(6);
    expect(activeFilters({ diet: ["vegan"], cuisine: ["Punjab", "Kerala"], meal: [] })).toBe(3);
  });
  it("works out diets from ingredients", () => {
    expect(ids("", { diet: ["vegan"] })).toEqual(["arrabbiata", "baingan-bharta", "dhokla", "satay"]);
    expect(ids("", { diet: ["jain"] })).toEqual(["arrabbiata", "baingan-bharta", "dhokla", "satay"]);
    expect(ids("", { diet: ["non_vegetarian"] })).toEqual(["fish"]);
  });
  it("can never bring back something the profile excludes", () => {
    const veg = person({ safety: profile({ diet: { pattern: "vegetarian" } }) });
    const r = search(veg, c, "", { diet: ["non_vegetarian"] });
    expect(r).toMatchObject({ results: [], hiddenMessage: "1 recipe hidden because of your profile", nothingFound: { cause: "profile" } });
  });
  it("filters by nutrition", () => {
    const list = catalogue([mk("big-tofu", [["firm-tofu", 1000, "g", 1000]]), mk("small-tofu", ["firm-tofu"])]);
    expect(search(person(), list, "", { nutrition: ["high_protein"] }).results.map((x) => x.recipe.id)).toEqual(["big-tofu"]);
  });
});

describe("results", () => {
  it("names the cause when nothing is found", () => {
    const nut = person({ safety: allergicTo(["peanut"]) });
    expect(search(person(), c, "zzzz").nothingFound).toMatchObject({ cause: "search", message: 'No recipes match “zzzz”.' });
    expect(search(person(), c, "tofu", { meal: ["breakfast"] }).nothingFound?.cause).toBe("filters");
    expect(search(nut, c, "tofu").nothingFound?.cause).toBe("profile");
    expect(search(nut, c, "tofu", { meal: ["breakfast"] }).nothingFound?.cause).toBe("profile");
    expect(search(person(), c, "tofu").nothingFound).toBeUndefined();
  });
  it("counts hidden recipes without naming them", () => {
    const r = search(person({ safety: allergicTo(["peanut", "egg"]) }), c);
    expect(r.hiddenMessage).toBe("2 recipes hidden because of your profile");
    expect(JSON.stringify(r)).not.toMatch(/Satay|Egg Curry/);
  });
  it("labels missing equipment and recipes hidden by the person", () => {
    const r = search(person({ safety: profile({ equipment: ["stove"] }), activity: { neverRecommend: ["fish"] } }), c).results;
    expect(r.find((x) => x.recipe.id === "dhokla")!.note).toBe("Needs a steamer");
    expect(r.find((x) => x.recipe.id === "fish")!.note).toBe("Hidden by you");
    expect(r.find((x) => x.recipe.id === "satay")!.note).toBeUndefined();
  });
  it("sorts by recommendation, or A to Z", () => {
    const p = person({ activity: { ratings: { satay: "loved" } } });
    expect(search(p, c).results[0]!.recipe.id).toBe("satay");
    expect(search(p, c, "", {}, "a_to_z").results.map((x) => x.recipe.name)).toEqual(["Baingan Bharta", "Egg Curry", "Khaman Dhokla", "Macher Jhol", "Pasta Arrabbiata", "Tofu Satay"]);
  });
});

describe("suggestions while typing", () => {
  it("groups recipes, ingredients and cuisines", () => {
    const s = suggest(person(), c, "bai");
    expect(s.recipes).toEqual([{ id: "baingan-bharta", name: "Baingan Bharta" }]);
    expect(s.ingredients).toContainEqual({ id: "brinjal", name: "Brinjal", matched: "baingan" });
    expect(suggest(person(), c, "guj").cuisines).toEqual(["Gujarat"]);
    expect(suggest(person(), c, " ")).toEqual({ recipes: [], ingredients: [], cuisines: [] });
  });
  it("never names a blocked recipe", () => {
    expect(suggest(person({ safety: allergicTo(["peanut"]) }), c, "tofu").recipes).toEqual([]);
  });
});

it("finds the real recipes by everyday names", () => {
  const real = catalogue(loadAllRecipes());
  const find = (q: string) => search(person(), real, q).results.map((x) => x.recipe.id);
  expect(find("kidney beans")[0]).toBe("rajma-chawal");
  expect(find("shrimp")).toEqual(["garlic-prawn-pasta"]);
  expect(find("aubergine")).toContain("baingan-bharta");
  expect(find("chana masala")[0]).toBe("chole");
  expect(find("butter paneer")).toContain("paneer-makhani-jain");
  expect(find("pohe")).toEqual(["kanda-poha"]);
  const real2 = new Map(real.recipes.map((r) => [r.id, r]));
  for (const id of find("no onion garlic")) for (const l of real2.get(id)!.ingredients) for (const t of ["onion", "garlic"] as const) expect(real.ingredients.get(l.ingredient)!.allTraits.has(t), id).toBe(false);
  expect(find("no onion garlic").length).toBeGreaterThanOrEqual(12);
  expect(find("krapow")).toEqual(["thai-basil-tofu"]);
  expect(find("fenugreek")).toContain("methi-thepla");
  expect(find("bengali fish")).toEqual(["macher-jhol"]);
});
