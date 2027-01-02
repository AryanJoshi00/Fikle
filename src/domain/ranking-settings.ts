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
  /** FBK-06: a pass, or not being in the mood, says nothing about next week. */
  restFor: { passed: 1, not_in_the_mood: 1 } as Partial<Record<string, number>>,
  /** REC-10. `lately` looks back this many days. */
  soon: 25, savedToTry: 8, tooHard: -10, lately: { days: 3, main: -10, cuisine: -3, limit: -16 },
  /** DIS-15: how alike two dishes are. */
  alike: { main: 30, type: 15, cuisine: 15, mood: 8, least: 25 },
  /** PLN-13: choosing dishes for a week. */
  week: { resting: -40, repeat: -1000, avoid: -30, main: -12, mainNear: -25, cuisine: -4, cuisineSameDay: -8, leftover: 8, jitter: 10 },
  homeMinimum: 5,
  collectionMax: 6, treatsPerCollection: 1, collectionMin: 2,
} as const;
