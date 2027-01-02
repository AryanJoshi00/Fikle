/** Plain cooked food people often have left (KIT-18). Kept apart from recipes, which refer to it. */
export const LEFTOVERS = ["cooked_rice", "cooked_dal", "cooked_chickpeas", "cooked_beans", "cooked_vegetables", "boiled_potato", "flatbread", "cooked_chicken"] as const;
export type Leftover = (typeof LEFTOVERS)[number];
