/**
 * Is everything ready for testers? Checks the settings, the online database and the recipes, and changes nothing.
 *   npm run ready
 */
import { readFileSync } from "node:fs";
import { ingredients } from "../data/ingredients.ts";
import { nutritionTable, publishedRecipes } from "../src/catalogue.ts";
import type { NewAccount } from "../src/server/accounts.ts";
import { databaseChecks, settingsChecks, type Check } from "../src/server/ready.ts";
import { onlineAddress } from "../src/server/db.ts";
import { withOnlineDatabase } from "./online.ts";

const c = { recipes: publishedRecipes(), ingredients, nutrition: nutritionTable() }, checks: Check[] = settingsChecks(process.env, c);
const { accounts } = JSON.parse(readFileSync("db/local-accounts.json", "utf8")) as { accounts: NewAccount[] };
let reached = false;
if (onlineAddress(process.env)) await withOnlineDatabase(async (db) => { checks.push(...await databaseChecks(db, c, accounts, Date.now())); reached = true; });
const WORD = { ok: "OK    ", warn: "LOOK  ", stop: "TO DO " };
for (const k of ["stop", "warn", "ok"] as const) for (const x of checks.filter((y) => y.is === k)) console.log(`${WORD[k]} ${x.text}`);
const left = checks.filter((x) => x.is === "stop").length;
console.log(left || !reached ? `\nNot ready yet${left ? `: ${left} thing${left === 1 ? "" : "s"} to do` : ". The online database could not be checked"}.` : "\nReady for testers. Also try it once on a real iPhone and a real Android phone.");
if (left || !reached) process.exitCode = 1;
