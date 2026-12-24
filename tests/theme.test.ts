import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BROWSER_COLOUR } from "../src/ui/browser-colour.ts";

/** Guards for the design: the numbers in app/theme.css must stay readable, and screens must not bring numbers of their own. */
const css = readFileSync("app/theme.css", "utf8");
const night = css.slice(css.indexOf(".night {"));
const colour = (name: string, from = css) => { const v = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})\\b`, "i").exec(from)?.[1]; if (!v) throw new Error(`--color-${name} must be a colour like #1b1b1f`); return v; };
const light = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: string, b: string, from = css) => { const [x, y] = [light(colour(a, from)), light(colour(b, from))]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

describe("the style file (QLT-03)", () => {
  it.each([["ink", "surface"], ["ink", "soft"], ["muted", "surface"], ["muted", "soft"], ["danger", "surface"], ["on-accent", "accent"],
    ["ink", "tint"], ["ink", "haldi"], ["ink", "haldi-soft"], ["ink", "leaf-soft"], ["ink", "danger-soft"], ["accent", "surface"], ["accent", "tint"], ["accent", "soft"], ["accent", "leaf-soft"], ["accent", "haldi-soft"], ["leaf", "leaf-soft"], ["danger", "danger-soft"]])("%s text can be read on %s (4.5:1)", (a, b) => { expect(contrast(a, b)).toBeGreaterThanOrEqual(4.5); });
  it.each([["edge", "surface"], ["edge", "soft"], ["accent", "surface"]])("%s can be seen on %s (3:1)", (a, b) => { expect(contrast(a, b)).toBeGreaterThanOrEqual(3); });
  it.each([["ink", "surface"], ["ink", "tint"], ["muted", "surface"], ["accent", "surface"], ["accent", "tint"], ["on-accent", "accent"], ["ink", "haldi-soft"], ["ink", "leaf-soft"], ["danger", "danger-soft"]])("while cooking, %s text can be read on %s (4.5:1)", (a, b) => { expect(contrast(a, b, night)).toBeGreaterThanOrEqual(4.5); });
  it("matches the phone's own bars", () => { expect(BROWSER_COLOUR.toLowerCase()).toBe(colour("surface").toLowerCase()); });
});

describe("screens take every style from the style file", () => {
  const files = ["src/ui", "app"].flatMap((d) => readdirSync(d, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(d, f)));
  // Shown when the app itself cannot start, so it cannot rely on the style file.
  const own = files.filter((f) => !/global-error|browser-colour/.test(f));
  it("looks at every screen", () => { expect(own.length).toBeGreaterThan(50); });
  it.each(own)("%s", (f) => {
    const text = readFileSync(f, "utf8");
    expect(text.match(/#[0-9a-f]{3,8}\b(?=["'\]; ])|\b(?:rgb|hsl|oklch)a?\(/gi) ?? [], "a colour").toEqual([]);
    // Layout sums built from the style file are fine. A size, colour or corner of its own is not.
    const odd = [...text.matchAll(/[\w:-]+-\[([^\]]*(?:px|rem|em|vw)[^\]]*)\]/g)].filter((m) => !/var\(--|env\(|minmax\(/.test(m[1]!)).map((m) => m[0]);
    expect(odd, "a size of its own").toEqual([]);
  });
});
