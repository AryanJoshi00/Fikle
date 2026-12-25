/** REC-01: every number that affects ranking, in one place. Starting values from PRD 7.3. */
export const RANKING = {
  kitchenMax: 35,
  cuisine: { like: 15, explore: 8, show_less: -20, hide: 0 },
  favouriteEach: 5, favouriteMax: 15,
  showLessEach: -10, showLessMin: -30,
  difficulty: 5, style: 5, nutrition: 8,
  /** `hotter` counts for each step above what they like. `tooSpicy`: at least as spicy as a dish they found too spicy. */
  spice: { match: 5, hotter: -10, tooSpicy: -10 },
  rating: { loved: 20, liked: 10, okay: 0, not_liked: -25 },
  similar: { loved: 3, liked: 1, okay: 0, not_liked: -2, savedOrPlanned: 1, limit: 12 },
  repeatedDinnerIngredient: -15, repeatedDinnerAfter: 2,
  restDays: 7,
  homeMinimum: 5,
  collectionMax: 6, treatsPerCollection: 1, collectionMin: 2,
} as const;
