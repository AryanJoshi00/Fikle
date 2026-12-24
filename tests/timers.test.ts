import { describe, expect, it } from "vitest";
import { loadAllRecipes } from "../src/catalogue.ts";
import { clockText, LONGEST_TIMER, stepTimers } from "../src/domain/timers.ts";

describe("timers read from a step (RCP-10)", () => {
  it.each([
    ["Simmer for 20 minutes.", [{ minutes: 20 }]], ["Fry for 8 to 10 minutes until golden.", [{ minutes: 8, upTo: 10 }]], ["Cook for 1 minute more.", [{ minutes: 1 }]], ["Simmer for 3 more minutes.", [{ minutes: 3 }]],
    ["Bake for 1 hour. Rest for 10 minutes.", [{ minutes: 60 }, { minutes: 10 }]], ["Prove for 1 to 2 hours.", [{ minutes: 60, upTo: 120 }]], ["Fry for 5 minutes. Turn, then 5 minutes again.", [{ minutes: 5 }]],
    ["Stir every 2 to 3 minutes.", []], ["Cook for 25 minutes, stirring every 5 minutes.", [{ minutes: 25 }]], ["Refrigerate within 2 hours.", []], ["It can take up to 18 hours.", []], ["Soak for at least 8 hours or overnight.", []],
    ["Cook the pasta for 1 minute less than the pack says.", []], ["Stir for 30 seconds.", []], ["Shape into 16 small patties.", []], ["Heat the oven to 220°C.", []], ["", []],
  ])("%s", (text, want) => { expect(stepTimers(text)).toEqual(want); });
  it("gives sensible timers for every step of every recipe", () => {
    let steps = 0;
    for (const r of loadAllRecipes()) for (const s of r.method) {
      const t = stepTimers(s);
      if (t.length) steps++;
      for (const x of t) { expect(x.minutes).toBeGreaterThanOrEqual(1); expect(x.minutes).toBeLessThanOrEqual(LONGEST_TIMER); if (x.upTo) expect(x.upTo).toBeGreaterThan(x.minutes); }
      expect(new Set(t.map((x) => x.minutes)).size, `${r.id}: two timers in one step would share a name`).toBe(t.length);
    }
    expect(steps).toBeGreaterThan(150);
  });
  it("writes the time left, never below zero", () => {
    expect([0, -5, 0.2, 59, 60, 65, 599, 3600, 3725].map(clockText)).toEqual(["0:00", "0:00", "0:01", "0:59", "1:00", "1:05", "9:59", "1:00:00", "1:02:05"]);
  });
});
