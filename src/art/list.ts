import { DISHES } from "./dishes.ts";

/** Whether public/dishes has a picture for this recipe. */
export const hasArt = (id: string): boolean => Object.hasOwn(DISHES, id);
