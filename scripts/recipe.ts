/**
 * Takes a recipe from draft to published. Nothing can be published until every check in PRD 12.4 is done.
 *   npm run recipe                                    what each recipe still needs
 *   npm run recipe -- cooked chole                    it was cooked today from the written steps (or add a date: 2027-01-15)
 *   npm run recipe -- alternative chole               it also works by its other method, such as a pot instead of a pressure cooker
 *   npm run recipe -- checked chole "Full name"       that person checked its allergens, diet and substitutes
 *   npm run recipe -- photo chole C:\photos\chole.jpg "A bowl of chole" "Photo by ..."
 *   npm run recipe -- publish chole                   testers can see it once the app is next put online
 *   npm run recipe -- unpublish chole                 takes it away again
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { ingredients } from "../data/ingredients.ts";
import { allergenFingerprint, publishingProblems, readRecipe, smallPhoto, type Recipe } from "../src/domain/recipe.ts";
import { changeRecipeFile, type FileChanges } from "../src/recipe-file.ts";

const [what = "list", id = "", ...rest] = process.argv.slice(2);
const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
const photos = join("public", "photos"), folder = join("data", "recipes");
class Stop extends Error {}
/** Read as a draft first, so that a published recipe that no longer qualifies can still be listed and put right. */
function open(text: string): { r: Recipe; live: boolean } {
  const raw = parse(text) as { status: string };
  return { r: readRecipe({ ...raw, status: "draft" }, ingredients), live: raw.status === "published" };
}
function problems(r: Recipe): string[] {
  const needs = publishingProblems(r, ingredients);
  if (r.photo && ![r.photo.file, smallPhoto(r.photo.file)].every((f) => existsSync(join(photos, f)))) needs.push("The photo file is missing. Add it again");
  return needs;
}

function list(): void {
  const all = readdirSync(folder).filter((f) => f.endsWith(".yaml")).sort().map((f) => open(readFileSync(join(folder, f), "utf8"))).map((x) => ({ ...x, needs: problems(x.r) }));
  for (const { r, live, needs } of all) console.log(`${live ? (needs.length ? "PROBLEM  " : "PUBLISHED") : needs.length ? "draft    " : "READY    "} ${r.id.padEnd(30)} ${needs.join(". ")}`);
  console.log(`\n${all.filter((x) => x.live).length} of ${all.length} published. ${all.filter((x) => !x.live && !x.needs.length).length} ready to publish.`);
}

async function savePhoto(file: string): Promise<string> {
  if (!existsSync(file) || !statSync(file).isFile()) throw new Stop(`There is no file at ${file}.`);
  const { default: sharp } = await import("sharp");
  const name = `${id}.webp`;
  mkdirSync(photos, { recursive: true });
  // Turned the right way up, cut to a 4:3 shape like the recipe page, and saved without hidden details such as where it was taken.
  const meta = await sharp(file).metadata().catch(() => { throw new Stop("That file can't be read as a photo. Use a JPG, PNG or WebP."); });
  if (Math.min(meta.width ?? 0, meta.height ?? 0) < 600) throw new Stop(`That photo is too small (${meta.width} × ${meta.height}). Use one at least 600 pixels on its short side.`);
  for (const [target, width] of [[name, 1200], [smallPhoto(name), 480]] as const) {
    await sharp(file).rotate().resize({ width, height: Math.round(width * 0.75), fit: "cover", position: "attention" }).webp({ quality: 78 }).toFile(join(photos, target));
  }
  return name;
}

async function change(): Promise<void> {
  const path = join(folder, `${id}.yaml`);
  if (!/^[a-z0-9-]+$/.test(id) || !existsSync(path)) throw new Stop(`There is no recipe called "${id}". Run "npm run recipe" to see them all.`);
  const text = readFileSync(path, "utf8"), { r, live } = open(text);
  let changes: FileChanges, said: string;
  if (what === "cooked") {
    const date = rest[0] ?? today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) throw new Stop("Write the date like 2027-01-15. It can't be in the future.");
    changes = { cookedOn: date }; said = `cooked on ${date}`;
  } else if (what === "checked") {
    const name = (rest[0] ?? "").trim();
    if (!name) throw new Stop(`Add the checker's name: npm run recipe -- checked ${id} "Full name"`);
    if (name.toLowerCase() === r.record.author.trim().toLowerCase()) throw new Stop("The person who checks can't be the author.");
    changes = { allergenReviewer: name, reviewedOn: today, reviewedVersion: allergenFingerprint(r, ingredients) }; said = `allergens checked by ${name}`;
  } else if (what === "photo") {
    const [file = "", description = "", rights = ""] = rest;
    if (!file || !description.trim() || !rights.trim()) throw new Stop(`Use: npm run recipe -- photo ${id} <file> "What the photo shows" "Who took it, or its licence"`);
    changes = { photo: { file: await savePhoto(file), description: description.trim(), rights: rights.trim() } }; said = "photo added";
  } else if (what === "alternative") {
    if (!r.equipment.some((e) => e.alternative && !e.alternative.verified)) throw new Stop(`${r.name} has no other method left to test.`);
    changes = {}; said = "the other method is tested";
  } else if (what === "publish") {
    const needs = problems(r);
    if (needs.length) throw new Stop(`${r.name} isn't ready:\n- ${needs.join("\n- ")}`);
    changes = { status: "published" }; said = "published. Testers will see it when the app is next put online";
  } else if (what === "unpublish") { changes = { status: "draft" }; said = "a draft again. Put the app online again to take it away from testers"; }
  else throw new Stop('Use: npm run recipe -- cooked|alternative|checked|photo|publish|unpublish <recipe>. "npm run recipe" lists them all.');
  // If anything about a published recipe stops being true, it goes back to a draft instead of breaking the app.
  let next = changeRecipeFile(text, changes);
  if (what === "alternative") next = next.replaceAll("verified: false", "verified: true");
  if (live && what !== "publish" && what !== "unpublish" && problems(open(next).r).length) { next = changeRecipeFile(next, { status: "draft" }); said += ". It is a draft again, because something else still needs doing"; }
  readRecipe(parse(next), ingredients);
  writeFileSync(path, next);
  console.log(`${r.name}: ${said}.`);
}

try { if (what === "list") list(); else await change(); } catch (e) {
  console.error(e instanceof Stop ? e.message : `Nothing was changed. ${e instanceof Error ? e.message : "Unknown problem"}`); process.exitCode = 1;
}
