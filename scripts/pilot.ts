/**
 * How the pilot is going, measured against the targets in PRD 15.4.
 *   npm run pilot           reads the online database
 *   npm run pilot -- test   reads the test copy on this computer, to see what the report looks like
 * The report is accounts-private-pilot.html. It holds testers' personal data, is never saved to GitHub, and should be deleted after the pilot.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ingredients } from "../data/ingredients.ts";
import { loadAllRecipes, nutritionTable, publishedRecipes } from "../src/catalogue.ts";
import { ENOUGH_RECIPES, pilotPeople, pilotResults, type PilotResults } from "../src/server/pilot.ts";
import { recentTrouble, type TroubleRow } from "../src/server/trouble.ts";
import { openLocal, type Db } from "../src/server/db.ts";
import { withOnlineDatabase } from "./online.ts";

const FILE = "accounts-private-pilot.html", test = process.argv[2] === "test";
const esc = (s: string | number) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const when = (t: number | null) => (t ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(t) : "Never");
const words = (xs: [string, number][]) => xs.map(([w, n]) => `${esc(w.replaceAll("_", " "))} ${n}`).join(", ");
const table = (head: string[], rows: (string | number)[][], none: string) => (rows.length ? `<div class="wide"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : `<p>${none}</p>`);

const WHERE = { page: "Opening", request: "Loading in", change: "Saving in", phone: "On a phone, in" }, ERROR_DAYS = 30;
function page(r: PilotResults, published: number, errors: TroubleRow[]): string {
  const alerts = [
    ...r.conflicts.map((c) => `<b>Pause the pilot.</b> ${esc(c.username)} was shown ${esc(c.recipe)}, which conflicts with their profile.`),
    ...r.tooFew.map((e) => `${esc(e.username)} has only ${e.eligible} recipes. Everyone needs at least ${ENOUGH_RECIPES}. Add recipes, never loosen a rule.`),
    ...r.each.filter((e) => e.quiet).map((e) => `${esc(e.username)} hasn't used Fickle for a week.`),
  ];
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Fickle pilot results</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:70rem;margin:0 auto;padding:1.5rem;color:#222;background:#fff}h2{margin-top:2.5rem}table{border-collapse:collapse}th,td{border:1px solid #ccc;padding:.4rem .6rem;text-align:left;vertical-align:top}th{background:#eee}.wide{overflow-x:auto}.alert{background:#fff3cd;border-left:4px solid #b7791f;padding:.6rem 1rem}small{color:#555}</style>
<h1>Fickle pilot results</h1><p>Made ${when(Date.now())}${test ? ", from the test copy on this computer" : ""}. ${published} recipes counted. <b>This page holds personal data. Don't share it, and delete it after the pilot.</b></p>
${alerts.length ? alerts.map((a) => `<p class="alert">${a}</p>`).join("") : "<p>Nothing needs your attention.</p>"}
<h2>Targets</h2>${table(["Question", "So far", "Target", "Met?", "How it is counted"], [...r.targets.map((t) => [esc(t.question), `${t.done} of ${t.of}`, t.target, t.met ? "Yes" : "Not yet", esc(t.how)]), ["Is it trustworthy?", `${r.conflicts.length} conflicting recipes shown`, 0, r.conflicts.length ? "<b>No</b>" : "Yes", "Recipes shown or opened that the current profile rules out, since that profile last changed."]], "")}
<p><small>Ten people show patterns, not proof. "Reset learning" removes a person's cooking history, so their numbers can go down.</small></p>
<h2>Testers</h2>${table(["Tester", "Set up", "Recipes that fit", "Days used", "Last used", "Saved", "Planned", "Cooked", "Kitchen views", "Empty searches", "Score"], r.each.map((e) => [`${esc(e.firstName)} (${esc(e.username)})`, e.onboarded ? "Yes" : "No", e.eligible ?? "&ndash;", e.activeDays, when(e.lastSeen), e.saved, e.planned, e.cooked, e.kitchen, e.emptySearches, e.score ?? "&ndash;"]), "No testers yet.")}
<h2>Errors in the last ${ERROR_DAYS} days</h2><p><small>These never say who it happened to or what they typed. Send this table to whoever fixes Fickle.</small></p>${table(["Where", "What", "Times", "On how many days", "Last", "Place in the code", "Version"], errors.map((e) => [`${WHERE[e.source]} ${esc(e.place)}`, esc(e.name), e.times, e.days, when(e.lastAt), esc(e.spot || "–"), esc(e.version)]), "None.")}
<h2>Feedback</h2>${table(["When", "Tester", "About", "Message", "Score", "Screen", "Version"], r.feedback.map((f) => [when(f.at), esc(f.username), esc(f.type.replaceAll("_", " ")), esc(f.message).replaceAll("\n", "<br>"), f.score ?? "&ndash;", esc(f.screen), esc(f.version)]), "None yet.")}
<h2>Recipes</h2>${table(["Recipe", "Shown", "Opened", "Saved", "Planned", "Cooked", "Ratings", "Reasons given", "Never again"], r.recipes.map((x) => [esc(x.name), x.shown, x.opened, x.saved, x.planned, x.cooked, words(x.ratings), words(x.reasons), x.never]), "No recipes.")}</html>`;
}
async function report(db: Db): Promise<void> {
  const recipes = test ? loadAllRecipes() : publishedRecipes();
  const r = pilotResults(await pilotPeople(db), { recipes, ingredients, nutrition: nutritionTable() }, Date.now());
  const errors = await recentTrouble(db, ERROR_DAYS), times = errors.reduce((n, e) => n + e.times, 0);
  writeFileSync(FILE, page(r, recipes.length, errors), { mode: 0o600 });
  console.log(`${r.targets.filter((t) => t.met).length} of ${r.targets.length} targets met so far. ${r.conflicts.length ? `STOP: ${r.conflicts.length} conflicting recipes were shown.` : "No conflicting recipes shown."} ${times ? `${times} error${times === 1 ? "" : "s"}` : "No errors"} in the last ${ERROR_DAYS} days. The full report is in ${FILE}.`);
}

if (!test) await withOnlineDatabase(report);
else {
  const dir = process.env["FICKLE_DATA_DIR"] ?? ".data", used = join(dir, "in-use");
  let running = false;
  if (existsSync(used)) try { process.kill(Number(readFileSync(used, "utf8")), 0); running = true; } catch (e) { running = (e as NodeJS.ErrnoException).code === "EPERM"; }
  if (running || !existsSync(join(dir, "db"))) { console.error(running ? "Fickle is running on this computer. Close it first, then run this again." : "There is no test copy yet. Start Fickle once with: npm run dev"); process.exitCode = 1; } else {
    const db = await openLocal(join(dir, "db"));
    try { await report(db); } finally { await db.close(); }
  }
}
