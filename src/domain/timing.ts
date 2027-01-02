import { START_AHEAD_FROM, type Recipe } from "./recipe.ts";
import type { Time } from "./vocabulary.ts";

/** Everything about how long a dish really takes (RCP-14, DIS-14). Waiting is never hidden inside another number. */
export const minutesText = (m: number): string => {
  const h = Math.floor(m / 60), rest = m % 60;
  return [h && `${h} hr`, (rest || !h) && `${rest} min`].filter(Boolean).join(" ");
};
export const activeMinutes = (r: Recipe) => r.minutes.prep + r.minutes.cook;
export const totalMinutes = (r: Recipe) => activeMinutes(r) + r.minutes.waiting;
export const needsAhead = (r: Recipe) => r.minutes.waiting >= START_AHEAD_FROM;

type Wait = Recipe["waits"][number];
const VERB = { soak: "Soak", marinate: "Marinate", chill: "Refrigerate", rest: "Rest", cool: "Cool", drain: "Hang", ferment: "Ferment" } as const;
const length = (w: Wait) => `${minutesText(w.minutes)}${w.overnight ? (w.fridge === "overnight" ? ", or overnight in the fridge" : " or overnight") : ""}`;
const cold = (w: Wait) => (w.fridge === "always" ? " in the fridge" : "");
/** "Soak the rajma for 8 hr or overnight" */
export const waitText = (w: Wait): string => `${VERB[w.kind]} ${w.what}${cold(w)} for ${length(w)}${w.serving ? " before serving" : ""}`;
/** Short words for a card, only when they change what someone can cook now: "Soak 8 hr or overnight". */
export function aheadLabel(r: Recipe): string | undefined {
  if (!needsAhead(r)) return undefined;
  const long = [...r.waits].sort((a, b) => b.minutes - a.minutes)[0];
  return long ? `${VERB[long.kind]} ${length(long)}${cold(long)}` : "Prepare in advance";
}

const TEST: Record<Time, (r: Recipe) => boolean> = {
  under_15: (r) => totalMinutes(r) <= 15, under_30: (r) => totalMinutes(r) <= 30, under_60: (r) => totalMinutes(r) <= 60,
  ahead: needsAhead,
  overnight: (r) => needsAhead(r) && r.waits.some((w) => w.overnight && w.minutes >= START_AHEAD_FROM),
  // Started at about 8 in the morning, it is ready for dinner at 8.
  morning: (r) => r.minutes.waiting >= 120 && totalMinutes(r) <= 720,
  slow: (r) => r.minutes.cook >= 45,
};
export const fitsTime = (r: Recipe, t: Time): boolean => TEST[t](r);
