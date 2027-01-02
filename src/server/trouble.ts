import { APP_VERSION } from "../version.ts";
import type { Db } from "./db.ts";

/**
 * The record of errors (TEC-14). An error's own message can repeat what someone typed, so it is never kept.
 * Only fixed words, page patterns and positions in Fickle's own code are.
 */
export type Source = "page" | "request" | "change" | "phone";
export interface Trouble { source: Source; place: string; name: string; spot: string }
export const KEEP_DAYS = 90;

const NAMES = new Set(["Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError", "ZodError", "PostgresError", "AbortError", "TimeoutError", "DOMException", "PlanError", "NotAllowedError", "QuotaExceededError", "SecurityError", "InvalidStateError"]);
const PLACES = new Set(["/", "/signin", "/consent", "/start", "/start/review", "/start/*", "/discover", "/discover/search", "/discover/surprise", "/now", "/plan/cook", "/plan/week", "/kitchen", "/kitchen/leftovers", "/kitchen/matches", "/kitchen/quick", "/kitchen/staples", "/plan", "/plan/choose", "/plan/shopping",
  "/cookbook", "/cookbook/cooked", "/profile", "/profile/edit", "/profile/edit/*", "/profile/feedback", "/profile/hidden", "/profile/privacy", "/profile/settings", "/recipe/*", "/recipe/*/cook", "/recipe/*/similar", "/api/count", "/api/seen", "/api/suggest", "/api/trouble", "/api/ping"]);

/** "/recipe/chole?serves=4" becomes "/recipe/*", so nobody can tell which recipe it was. */
export function placeOf(path: string): string {
  const p = path.replace(/[?#].*$/s, "").replace(/\/+$/, "") || "/";
  if (PLACES.has(p)) return p;
  const wide = p.replace(/^\/recipe\/[^/]+/, "/recipe/*").replace(/^\/(start|profile\/edit)\/[^/]+$/, "/$1/*");
  return PLACES.has(wide) ? wide : "other";
}
export const nameOf = (name: unknown, code?: unknown): string =>
  `${typeof name === "string" && NAMES.has(name) ? name : "Error"}${typeof code === "string" && /^([0-9A-Z]{5}|E[A-Z]{3,15}|[A-Z]+_[A-Z_]{2,30})$/.test(code) ? ` ${code}` : ""}`;
/** The first line of Fickle's own code in the error, such as "chunk.js:12:340". */
export function spotOf(stack: unknown): string {
  for (const line of typeof stack === "string" ? stack.split("\n").slice(0, 60) : []) {
    const at = /^\s*(?:at\s|[^\s@]*@).*?([\w.~[\]-]{1,80}\.(?:js|mjs|ts|tsx)):(\d{1,7}):(\d{1,7})\)?\s*$/.exec(line);
    if (at && !line.includes("node_modules") && !line.includes("node:")) return `${at[1]}:${at[2]}:${at[3]}`;
  }
  return "";
}
export function describe(source: Source, path: string, e: unknown): Trouble {
  const x = (typeof e === "object" && e !== null ? e : {}) as { name?: unknown; code?: unknown; stack?: unknown };
  return { source, place: placeOf(path), name: nameOf(x.name, x.code), spot: spotOf(x.stack) };
}

const version = `${APP_VERSION}${/^[0-9a-f]{7,40}$/.test(process.env["VERCEL_GIT_COMMIT_SHA"] ?? "") ? ` ${process.env["VERCEL_GIT_COMMIT_SHA"]!.slice(0, 7)}` : ""}`;
/** The same error on the same day is one row with a count, so a fault that repeats can't fill the database. */
export const keepTrouble = (db: Db, t: Trouble): Promise<void> => db.tx(async (q) => {
  await q(`insert into fickle.errors (day, version, source, place, name, spot) values ((now() at time zone 'Asia/Kolkata')::date, $1, $2, $3, $4, $5)
    on conflict (day, version, source, place, name, spot) do update set times = least(fickle.errors.times + 1, 1000000), last_at = now()`, [version, t.source, t.place, t.name, t.spot]);
  await q("delete from fickle.errors where day < current_date - $1::int", [KEEP_DAYS]);
});

export interface TroubleRow { source: Source; place: string; name: string; spot: string; version: string; times: number; days: number; lastAt: number }
export const recentTrouble = (db: Db, days: number): Promise<TroubleRow[]> => db.tx((q) => q<TroubleRow>(`select source, place, name, spot, version, sum(times)::int as times, count(*)::int as days, (extract(epoch from max(last_at)) * 1000)::float8 as "lastAt"
  from fickle.errors where day > (now() at time zone 'Asia/Kolkata')::date - $1::int group by source, place, name, spot, version order by times desc, "lastAt" desc`, [days]));
