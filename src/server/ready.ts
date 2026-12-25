import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { Catalogue } from "../domain/person.ts";
import { passwordMatches, type NewAccount } from "./accounts.ts";
import { certificateFor, onlineAddress, type Db } from "./db.ts";
import { pilotPeople, pilotResults } from "./pilot.ts";
import { recentTrouble } from "./trouble.ts";

/** What must be true before testers get the link (TEC-09). "warn" is worth fixing but does not stop the pilot. */
export interface Check { is: "ok" | "warn" | "stop"; text: string }
export const LAUNCH_RECIPES = 40, TESTERS = 10;

export function settingsChecks(env: Record<string, string | undefined>, c: Catalogue): Check[] {
  const out: Check[] = [], url = onlineAddress(env), contact = env["PILOT_CONTACT"]?.trim();
  const n = c.recipes.length;
  out.push(n >= LAUNCH_RECIPES ? { is: "ok", text: `${n} recipes are published.` } : { is: "stop", text: `${n} recipes are published. The pilot needs ${LAUNCH_RECIPES}. See what each one still needs with: npm run recipe` });
  if (!contact) out.push({ is: "stop", text: "PILOT_CONTACT is empty, so testers can't see who to ask for help. Use a first name." });
  else if (/@|\d{5,}/.test(contact.replace(/[\s-]/g, ""))) out.push({ is: "stop", text: "PILOT_CONTACT looks like a phone number or email address. Anyone who opens the sign-in page can read it, so use a first name." });
  else out.push({ is: "ok", text: "The sign-in page says who to ask for help." });
  if (!url) out.push({ is: "stop", text: "DATABASE_URL is missing. Add it to a file called .env.online in this folder." });
  else {
    if (/@db\.[^/]*\.supabase\.co/.test(url)) out.push({ is: "warn", text: "DATABASE_URL is Supabase's direct address, which Vercel usually can't reach. Use the one called Transaction pooler." });
    if (!certificateFor(url, env["DATABASE_CA"])) out.push({ is: "warn", text: "DATABASE_CA is empty. The connection is encrypted, but Fickle can't confirm it is really talking to your database. Add the provider's certificate." });
  }
  return out;
}

/** Only reads. Nothing in the database is changed. */
export async function databaseChecks(db: Db, c: Catalogue, madeUp: readonly NewAccount[], now: number): Promise<Check[]> {
  const out: Check[] = [];
  const [table] = await db.tx((q) => q<{ there: boolean }>("select to_regclass('public.fickle_migrations') is not null as there"));
  const done = new Set(table?.there ? (await db.tx((q) => q<{ name: string }>("select name from public.fickle_migrations"))).map((r) => r.name) : []);
  const files = readdirSync(join(process.cwd(), "db", "migrations")).filter((f) => f.endsWith(".sql"));
  if (files.some((f) => !done.has(f))) return [{ is: "stop", text: "The database isn't ready for this version. Run: npm run db:migrate" }];
  out.push({ is: "ok", text: "The database is connected and up to date." });

  const open = await db.tx((q) => q("select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname = 'fickle' and relkind = 'r' and not relrowsecurity"));
  out.push(open.length ? { is: "stop", text: "Private records are not protected in every table. Don't let testers in. Ask for help with the database." } : { is: "ok", text: "Each person's records are private." });

  const accounts = await db.tx((q) => q<{ username: string; role: string; password_hash: string }>("select username, role, password_hash from fickle.accounts"));
  const testers = accounts.filter((a) => a.role === "tester").length;
  out.push(testers === TESTERS ? { is: "ok", text: `${testers} tester accounts exist.` } : { is: testers ? "warn" : "stop", text: `${testers} tester accounts exist, and the plan is ${TESTERS}. Make them with: npm run accounts:create` });
  const known: string[] = [];
  for (const m of madeUp) { const a = accounts.find((x) => x.username === m.username); if (a && await passwordMatches(m.password, a.password_hash)) known.push(a.username); }
  if (known.length) out.push({ is: "stop", text: `These accounts use a password that is public in this project: ${known.join(", ")}. Give each a new one with: npm run tester -- password <username>` });

  const errors = (await recentTrouble(db, 7)).reduce((n, e) => n + e.times, 0);
  out.push(errors ? { is: "warn", text: `Fickle had ${errors} error${errors === 1 ? "" : "s"} in the last 7 days. See them with: npm run pilot` } : { is: "ok", text: "No errors in the last 7 days." });

  const r = pilotResults(await pilotPeople(db), c, now), ready = r.each.filter((e) => e.onboarded).length;
  for (const e of r.tooFew) out.push({ is: "stop", text: `${e.username} has only ${e.eligible} recipes that fit. Everyone needs at least 12. Add recipes, never loosen a rule.` });
  if (ready && !r.tooFew.length) out.push({ is: "ok", text: `Everyone who has set up a profile (${ready}) has enough recipes.` });
  if (!ready) out.push({ is: "warn", text: "Nobody has set up a profile yet, so it's too early to tell whether each tester has enough recipes. Run this again after they have." });
  return out;
}
