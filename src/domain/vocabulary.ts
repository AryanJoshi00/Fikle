/** Fixed word lists used everywhere. PRD sections 5.4, 5.5 and 5.6. */

/** PRO-01 */
export const ALLERGENS = [
  "milk", "egg", "fish", "crustacean", "mollusc", "peanut", "tree_nut",
  "wheat_gluten", "soy", "sesame", "mustard", "sulphite",
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export const ALLERGEN_LABEL: Record<Allergen, string> = {
  milk: "milk", egg: "egg", fish: "fish", crustacean: "crustaceans", mollusc: "molluscs",
  peanut: "peanuts", tree_nut: "tree nuts", wheat_gluten: "wheat/gluten", soy: "soy",
  sesame: "sesame", mustard: "mustard", sulphite: "sulphites",
};

/** Food groups a person can exclude. */
export const TRAITS = [
  "meat", "poultry", "fish", "seafood", "egg", "dairy", "honey", "gelatine", "alcohol",
  "beef", "pork", "onion", "garlic", "potato", "carrot", "beetroot", "radish", "other_root",
  "mushroom", "brinjal", "fresh_ginger", "fresh_turmeric",
] as const;
export type Trait = (typeof TRAITS)[number];

export const TRAIT_LABEL: Record<Trait, string> = {
  meat: "meat", poultry: "poultry", fish: "fish", seafood: "seafood", egg: "egg", dairy: "dairy",
  honey: "honey", gelatine: "gelatine or animal rennet", alcohol: "alcohol", beef: "beef",
  pork: "pork", onion: "onion", garlic: "garlic", potato: "potato", carrot: "carrot",
  beetroot: "beetroot", radish: "radish", other_root: "root vegetables", mushroom: "mushroom",
  brinjal: "brinjal", fresh_ginger: "fresh ginger", fresh_turmeric: "fresh turmeric",
};

export const DIET_PATTERNS = [
  "vegetarian", "eggetarian", "vegan", "pescatarian", "non_vegetarian", "jain", "custom",
] as const;
export type DietPattern = (typeof DIET_PATTERNS)[number];

/** Groups offered by the Custom diet. */
export const CUSTOM_GROUPS = [
  "meat", "poultry", "fish", "seafood", "egg", "dairy", "honey", "gelatine", "alcohol",
] as const satisfies readonly Trait[];

/** PRD 5.4. Jain and Custom take their exclusions from the person, not from here. */
export const DIET_EXCLUSIONS: Record<Exclude<DietPattern, "jain" | "custom">, readonly Trait[]> = {
  vegetarian: ["meat", "poultry", "fish", "seafood", "egg", "gelatine"],
  eggetarian: ["meat", "poultry", "fish", "seafood", "gelatine"],
  vegan: ["meat", "poultry", "fish", "seafood", "egg", "gelatine", "dairy", "honey"],
  pescatarian: ["meat", "poultry"],
  non_vegetarian: [],
};

/** JAN-01: ticked for review. These are suggestions, never rules, until confirmed. */
export const JAIN_SUGGESTED: readonly Trait[] = [
  "meat", "poultry", "fish", "seafood", "egg", "gelatine", "onion", "garlic", "potato",
  "carrot", "beetroot", "radish", "other_root",
];
/** JAN-02: shown unticked. */
export const JAIN_OPTIONAL: readonly Trait[] = [
  "honey", "mushroom", "brinjal", "fresh_ginger", "fresh_turmeric", "dairy", "alcohol",
];

/** PRO-07 */
export const EQUIPMENT = [
  "stove", "pressure_cooker", "mixer_blender", "oven", "microwave", "air_fryer", "steamer",
  "tawa", "kadhai", "rice_cooker", "grill",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  stove: "a stove", pressure_cooker: "a pressure cooker", mixer_blender: "a mixer-grinder or blender",
  oven: "an oven", microwave: "a microwave", air_fryer: "an air fryer", steamer: "a steamer",
  tawa: "a tawa", kadhai: "a kadhai", rice_cooker: "a rice cooker", grill: "a grill",
};
