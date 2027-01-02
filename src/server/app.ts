import "server-only";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { ingredients } from "../../data/ingredients.ts";
import { loadAllRecipes, nutritionTable } from "../catalogue.ts";
import type { Catalogue } from "../domain/person.ts";
import { withToday } from "../domain/ranking.ts";
import { accountForToken, createAccount, type Account, type NewAccount } from "./accounts.ts";
import { clockIn } from "./clock.ts";
import { asAccount, migrate, onlineAddress, openLocal, openOnline, type Db } from "./db.ts";
import { CONSENT_VERSION, type Ctx } from "./service.ts";
import { load, type Loaded } from "./store.ts";

/** Only Vercel may use Vercel's own name for the address, so settings copied to a computer can't point its test copy at real people's data. */
const address = () => (process.env["VERCEL"] ? onlineAddress(process.env) : process.env["DATABASE_URL"]);
/** With an online database the app is online. Without one, this is a test copy on someone's own computer. */
export const isOnline = () => Boolean(address());

/** Everything the running app keeps open. Held globally so that code reloads do not open it twice. */
interface Shared { db?: Promise<Db>; catalogues?: { published: Catalogue; withDrafts: Catalogue } }
const shared = ((globalThis as { fickle?: Shared }).fickle ??= {});

/** Two copies of the app writing to the same files would damage them, so only one may run. */
function claim(dir: string): void {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "in-use");
  let other = 0;
  try { other = Number(readFileSync(file, "utf8")); } catch { /* nobody has it */ }
  if (other && other !== process.pid) {
    let running = true;
    try { process.kill(other, 0); } catch (e) { running = (e as NodeJS.ErrnoException).code === "EPERM"; }
    if (running) throw new Error(`Fickle is already running on this computer (process ${other}). Close that copy first.`);
  }
  writeFileSync(file, String(process.pid));
  process.once("exit", () => { try { rmSync(file); } catch { /* already gone */ } });
}

async function openDb(): Promise<Db> {
  const url = address();
  if (url) return openOnline(url, process.env["DATABASE_CA"]);
  // On a hosting service this would mean lost data and well-known passwords, so refuse.
  if (process.env["VERCEL"]) throw new Error("DATABASE_URL is missing");
  const dir = process.env["FICKLE_DATA_DIR"] ?? join(process.cwd(), ".data");
  claim(dir);
  const db = await openLocal(join(dir, "db"));
  await migrate(db);
  const [any] = await db.tx((q) => q("select 1 from fickle.accounts limit 1"));
  if (!any) {
    const { accounts } = JSON.parse(readFileSync(join(process.cwd(), "db", "local-accounts.json"), "utf8")) as { accounts: NewAccount[] };
    for (const a of accounts) await createAccount(db, a);
  }
  return db;
}
export const getDb = (): Promise<Db> => (shared.db ??= openDb().catch((e: unknown) => { delete shared.db; throw e; }));

/** The recipes one person may see. Online, testers get only published ones. Admins, and everyone in the test copy, also get drafts, which are labelled (TEC-04). */
function catalogueFor(a: Account): Catalogue {
  if (!shared.catalogues) {
    const withDrafts: Catalogue = { recipes: loadAllRecipes(), ingredients, nutrition: nutritionTable() };
    shared.catalogues = { withDrafts, published: { ...withDrafts, recipes: withDrafts.recipes.filter((r) => r.status === "published") } };
  }
  return !isOnline() || a.role === "internal" ? shared.catalogues.withDrafts : shared.catalogues.published;
}

export const sessionCookie = () => (isOnline() ? "__Host-fickle" : "fickle");
export const TIME_ZONE_COOKIE = "fickle-tz";

/** Turns a moment into a date where this person is. */
export async function dayOf(): Promise<(at: number) => string> { const tz = (await cookies()).get(TIME_ZONE_COOKIE)?.value; return (at) => clockIn(tz, at).day; }
/** Who testers ask for help (ACC-07), such as "Asha on WhatsApp". Set PILOT_CONTACT; anyone who opens the sign-in page can read it. */
export const pilotContact = () => process.env["PILOT_CONTACT"]?.trim().slice(0, 100) || "the person who gave you your username and password";

/** Who is signed in. Looked up once per request, and always checked again on the server. */
export const currentAccount = cache(async (): Promise<Account | undefined> => {
  const token = (await cookies()).get(sessionCookie())?.value;
  return token ? accountForToken(await getDb(), token) : undefined;
});

async function contextFor(a: Account): Promise<Ctx> {
  return { db: await getDb(), accountId: a.id, catalogue: catalogueFor(a), clock: clockIn((await cookies()).get(TIME_ZONE_COOKIE)?.value) };
}
export const hasAgreed = (a: Account) => a.consentVersion === CONSENT_VERSION;

export async function requireAccount(): Promise<Account> {
  const a = await currentAccount();
  if (a) return a;
  const from = (await headers()).get("x-fickle-path");
  redirect(from && from !== "/" ? `/signin?next=${encodeURIComponent(from)}` : "/signin");
}
/** For the onboarding screens: signed in and agreed, but not finished yet. */
export async function requireOnboarding() {
  const account = await requireAccount();
  if (!hasAgreed(account)) redirect("/consent");
  if (account.onboarded) redirect("/");
  return { account, x: await contextFor(account) };
}

export interface Me { account: Account; x: Ctx; d: Loaded }
/** For every screen inside the app (ONB-05). If the profile cannot be read this throws, so nothing is shown unfiltered (SAF-06). */
export const me = cache(async (): Promise<Me> => {
  const account = await requireAccount();
  if (!hasAgreed(account)) redirect("/consent");
  if (!account.onboarded) redirect("/start");
  const x = await contextFor(account);
  const d = await asAccount(x.db, x.accountId, (q) => load(q, x.catalogue));
  return { account, x, d: { ...d, person: withToday(d.person, x.clock) } };
});

/** The context for an action or data request, or undefined if this person may not do it yet. */
export async function contextIf(ready: "onboarded" | "agreed" | "signed_in"): Promise<Ctx | undefined> {
  const a = await currentAccount();
  if (!a || (ready !== "signed_in" && !hasAgreed(a)) || (ready === "onboarded" && !a.onboarded)) return undefined;
  return contextFor(a);
}
