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

/**
 * Food groups that are one food in several forms. Refusing the ingredient on the left, such as "Garlic",
 * refuses the whole group, so it also covers products recorded only by group, such as curry paste.
 */
export const GROUP_OF_INGREDIENT: Readonly<Record<string, Trait>> = {
  onion: "onion", garlic: "garlic", potato: "potato", carrot: "carrot", beetroot: "beetroot", radish: "radish",
  mushroom: "mushroom", brinjal: "brinjal", ginger: "fresh_ginger", "fresh-turmeric": "fresh_turmeric",
  honey: "honey", beef: "beef", pork: "pork",
};
/** An allergy to any member of these groups covers the rest: shallot and onion, for example. */
export const SINGLE_FOOD_GROUPS: ReadonlySet<Trait> = new Set(Object.values(GROUP_OF_INGREDIENT));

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

/** Cuisines and Indian regions, with the word used in sentences ("Because you like Gujarati food"). */
export const REGIONS = {
  Maharashtra: "Maharashtrian", Gujarat: "Gujarati", Punjab: "Punjabi", Bengal: "Bengali",
  Rajasthan: "Rajasthani", "Tamil Nadu": "Tamil", Kerala: "Kerala", Karnataka: "Karnataka",
  "Andhra Pradesh": "Andhra", Goa: "Goan", Kashmir: "Kashmiri", "North India": "North Indian",
  "South India": "South Indian",
} as const;
export const CUISINES = {
  Indian: "Indian", Thai: "Thai", Italian: "Italian", Mexican: "Mexican", Japanese: "Japanese",
  Chinese: "Chinese", "Middle Eastern": "Middle Eastern", Mediterranean: "Mediterranean",
} as const;
export type Region = keyof typeof REGIONS;
export type Cuisine = keyof typeof CUISINES;
export type CuisineKey = Region | Cuisine;
export const CUISINE_WORD: Record<CuisineKey, string> = { ...REGIONS, ...CUISINES };
export const CUISINE_KEYS = Object.keys(CUISINE_WORD) as [CuisineKey, ...CuisineKey[]];

export const MEALS = ["breakfast", "lunch", "dinner", "snack", "dessert"] as const;
export type Meal = (typeof MEALS)[number];
export const DIFFICULTIES = ["easy", "medium", "advanced"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
/** Mildest first, so that places in this list can be compared. */
export const SPICES = ["none", "mild", "medium", "hot"] as const;
export type Spice = (typeof SPICES)[number];
export const SPICE_NAME: Record<Spice, string> = { none: "Not spicy", mild: "Mild", medium: "Medium", hot: "Hot" };
export const STYLES = ["everyday", "adventurous"] as const;
/** What someone feels like eating (DIS-13). "spicy" and "sweet" are worked out from the recipe, the rest are written in it. */
export const WRITTEN_MOODS = ["comfort", "light", "cheesy", "crunchy", "tangy", "indulgent"] as const;
export const MOODS = ["comfort", "spicy", "light", "cheesy", "crunchy", "tangy", "indulgent", "sweet"] as const;
export type Mood = (typeof MOODS)[number];
export const MOOD_NAME: Record<Mood, string> = {
  comfort: "Comfort food", spicy: "Something spicy", light: "Something light", cheesy: "Something cheesy", crunchy: "Something crunchy",
  tangy: "Something tangy", indulgent: "Something indulgent", sweet: "Something sweet",
};
/** How much time a dish really takes, waiting included (DIS-14). */
export const TIMES = ["under_15", "under_30", "under_60", "ahead", "overnight", "morning", "slow"] as const;
export type Time = (typeof TIMES)[number];
export const TIME_NAME: Record<Time, string> = {
  under_15: "Under 15 minutes", under_30: "Under 30 minutes", under_60: "Under an hour", ahead: "Requires advance preparation", overnight: "Overnight preparation",
  morning: "Prepare in the morning, eat later", slow: "Slow cooking",
};
export const WAITS = ["soak", "marinate", "chill", "rest", "cool", "drain", "ferment"] as const;
export const NUTRITION_TAGS = ["high_protein", "high_fibre", "lower_calorie", "lower_carbohydrate", "balanced"] as const;
export type NutritionTag = (typeof NUTRITION_TAGS)[number];
export const NUTRITION_LABEL: Record<NutritionTag, string> = {
  high_protein: "High protein", high_fibre: "High fibre", lower_calorie: "Lower calorie",
  lower_carbohydrate: "Lower carbohydrate", balanced: "Balanced",
};

/** PRO-07 */
export const EQUIPMENT = [
  "stove", "pressure_cooker", "mixer_blender", "oven", "microwave", "air_fryer", "steamer",
  "tawa", "kadhai", "rice_cooker", "grill",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const EQUIPMENT_NAME: Record<Equipment, string> = {
  stove: "Stove", pressure_cooker: "Pressure cooker", mixer_blender: "Mixer-grinder or blender", oven: "Oven or OTG", microwave: "Microwave",
  air_fryer: "Air fryer", steamer: "Steamer or idli stand", tawa: "Tawa", kadhai: "Kadhai", rice_cooker: "Rice cooker", grill: "Grill",
};
export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  stove: "a stove", pressure_cooker: "a pressure cooker", mixer_blender: "a mixer-grinder or blender",
  oven: "an oven", microwave: "a microwave", air_fryer: "an air fryer", steamer: "a steamer",
  tawa: "a tawa", kadhai: "a kadhai", rice_cooker: "a rice cooker", grill: "a grill",
};
