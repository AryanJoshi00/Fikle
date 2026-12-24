import { execFile } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { parse } from "yaml";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes } from "../src/catalogue.ts";
import { readRecipe, smallPhoto } from "../src/domain/recipe.ts";
import { changeRecipeFile } from "../src/recipe-file.ts";

const original = readFileSync("data/recipes/chole.yaml", "utf8").replace(/\r\n/g, "\n");

describe("changing one line of a recipe file", () => {
  it("leaves everything else exactly as it was, and can be undone", () => {
    const next = changeRecipeFile(original, { cookedOn: "2026-12-25", photo: { file: "chole.webp", description: "A bowl: \"chole\", hot", rights: "Own photo" } });
    const before = original.split("\n"), after = next.split("\n");
    expect(after.filter((l, i) => l !== before[i])).toHaveLength(2);
    expect(parse(next)).toMatchObject({ photo: { description: "A bowl: \"chole\", hot" }, record: { cookedOn: "2026-12-25" } });
    expect(changeRecipeFile(next, { cookedOn: null, photo: null })).toBe(original);
  });
  it("adds a missing record line at the end and refuses an unclear file", () => {
    expect(parse(changeRecipeFile(original, { reviewedVersion: "v1-abc" }))).toMatchObject({ record: { reviewedVersion: "v1-abc" } });
    expect(() => changeRecipeFile(`${original}status: draft\n`, { status: "published" })).toThrow(/more than once/);
    expect(() => changeRecipeFile("id: x\n", { status: "published" })).toThrow(/missing/);
  });
});

describe("npm run recipe", () => {
  const dir = mkdtempSync(join(tmpdir(), "fickle-recipe-")), file = join(dir, "data", "recipes", "chole.yaml");
  const run = (...args: string[]) => new Promise<{ ok: boolean; text: string }>((ok) => execFile(process.execPath, ["--experimental-strip-types", "--no-warnings", resolve("scripts/recipe.ts"), ...args], { cwd: dir }, (e, out, err) => ok({ ok: !e, text: out + err })));
  beforeAll(async () => {
    sharp.cache(false); // otherwise it keeps the pictures open
    mkdirSync(join(dir, "data", "recipes"), { recursive: true }); copyFileSync("data/recipes/chole.yaml", file);
    await sharp({ create: { width: 1600, height: 900, channels: 3, background: "#a40" } }).withExif({ IFD0: { Copyright: "secret-place" } }).jpeg().toFile(join(dir, "in.jpg"));
    await sharp({ create: { width: 300, height: 300, channels: 3, background: "#a40" } }).png().toFile(join(dir, "tiny.png"));
    writeFileSync(join(dir, "notes.txt"), "not a photo");
  });
  // Windows can keep a folder locked for a moment after a program in it ends.
  afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }), 90_000);

  it("publishes only when every step is done, and takes back a recipe that stops qualifying", async () => {
    expect((await run("publish", "chole")).text).toMatch(/isn't ready:[\s\S]*Not cooked[\s\S]*second person[\s\S]*No photo/);
    for (const bad of [["cooked", "chole", "2999-01-01"], ["checked", "chole"], ["checked", "chole", "researched draft"], ["cooked", "nope"], ["cooked", "../chole"], ["photo", "chole", "gone.jpg", "x", "y"], ["photo", "chole", "notes.txt", "x", "y"], ["photo", "chole", "tiny.png", "x", "y"], ["dance", "chole"]]) expect((await run(...bad)).ok, bad.join(" ")).toBe(false);
    expect(readFileSync(file, "utf8").replace(/\r\n/g, "\n")).toBe(original); // nothing half-done
    expect((await run("publish", "chole")).text).toMatch(/Alternative method not tested/);
    for (const good of [["cooked", "chole", "2026-12-01"], ["alternative", "chole"], ["checked", "chole", "Second Person"], ["photo", "chole", "in.jpg", "A bowl of chole", "Own photo"], ["publish", "chole"]]) expect(await run(...good), good.join(" ")).toMatchObject({ ok: true });
    expect(readRecipe(parse(readFileSync(file, "utf8")), ingredients).status).toBe("published");
    for (const [f, width] of [["chole.webp", 1200], ["chole-small.webp", 480]] as const) {
      const m = await sharp(readFileSync(join(dir, "public", "photos", f))).metadata();
      expect([m.width, m.height, m.exif]).toEqual([width, width * 0.75, undefined]); // no hidden details left in the photo
    }
    expect((await run()).text).toMatch(/PUBLISHED chole[\s\S]*1 of 1 published/);
    writeFileSync(file, readFileSync(file, "utf8").replace("ingredient: ginger,", "ingredient: garlic,"));
    expect((await run()).text).toMatch(/PROBLEM\s+chole.*needs checking again/);
    expect((await run("cooked", "chole", "2026-12-02")).text).toMatch(/draft again/);
    expect(parse(readFileSync(file, "utf8"))).toMatchObject({ status: "draft" });
  }, 60_000);
});

it("every recipe photo is in the project, in both sizes", () => {
  for (const r of loadAllRecipes()) if (r.photo) for (const f of [r.photo.file, smallPhoto(r.photo.file)]) expect(existsSync(join("public", "photos", f)), f).toBe(true);
});
