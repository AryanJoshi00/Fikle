import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Db } from "./db.ts";

/** Accounts, passwords and sign-in (PRD 5.1). Passwords are stored only as salted scrypt hashes. */

const COST = { N: 32768, r: 8, p: 1 };
const derive = (password: string, salt: Buffer, c = COST): Promise<Buffer> => new Promise((ok, fail) =>
  scrypt(password.normalize("NFKC"), salt, 32, { ...c, maxmem: 128 * 1024 * 1024 }, (e, key) => (e ? fail(e) : ok(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64url"), (await derive(password, salt)).toString("base64url")].join("$");
}
export async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [kind, N, r, p, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64url");
  const got = await derive(password, Buffer.from(salt, "base64url"), { N: Number(N), r: Number(r), p: Number(p) });
  return want.length === got.length && timingSafeEqual(want, got);
}

/** "internal" is an admin (ACC-01). */
export interface NewAccount { username: string; firstName: string; password: string; role: "tester" | "internal" }
export const cleanUsername = (s: string) => s.trim().toLowerCase();

export async function createAccount(db: Db, a: NewAccount): Promise<string> {
  const hash = await hashPassword(a.password);
  return db.tx(async (q) => {
    const [row] = await q<{ id: string }>("insert into fickle.accounts (username, first_name, password_hash, role) values ($1, $2, $3, $4) returning id",
      [cleanUsername(a.username), a.firstName, hash, a.role]);
    await q("insert into fickle.profiles (account_id) values ($1)", [row!.id]);
    await q("insert into fickle.kitchens (account_id) values ($1)", [row!.id]);
    return row!.id;
  });
}

export const SESSION_DAYS = 30; // ACC-04
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const FREE_TRIES = 5;
const FREE_TRIES_PER_NETWORK = 30;

export type SignIn = { ok: true; token: string; accountId: string } | { ok: false; reason: "no_match" | "slow_down" };
let decoy: Promise<string> | undefined;

/** ACC-05 and ACC-06. An unknown name takes as long, and is slowed down, exactly like a wrong password. */
export async function signIn(db: Db, username: string, password: string, network?: string): Promise<SignIn> {
  const name = cleanUsername(username).slice(0, 64);
  const keys = [`name:${name}`, ...(network ? [`net:${network.slice(0, 64)}`] : [])];
  // Each try is counted before the password is checked, so that many tries sent at the same moment can't all slip through.
  const start = await db.tx(async (q) => {
    await q("delete from fickle.sign_in_failures where last_at < now() - interval '1 day'");
    if ((await q("select 1 from fickle.sign_in_failures where key = any($1::text[]) and blocked_until > now()", [keys])).length) return { blocked: true as const };
    for (const key of keys) {
      const free = key.startsWith("net:") ? FREE_TRIES_PER_NETWORK : FREE_TRIES;
      // 5 seconds, doubling each time, up to 5 minutes. Someone else may have been first since the check above, so look again.
      const counted = await q(`insert into fickle.sign_in_failures as f (key, failures) values ($1, 1)
        on conflict (key) do update set failures = f.failures + 1, last_at = now(),
          blocked_until = case when f.failures + 1 >= $2::int then now() + least(300, 5 * power(2, least(10, f.failures + 1 - $2::int))) * interval '1 second' end
          where f.blocked_until is null or f.blocked_until <= now() returning 1 as done`, [key, free]);
      if (!counted.length) return { blocked: true as const };
    }
    return { blocked: false as const, account: (await q<{ id: string; password_hash: string }>("select id, password_hash from fickle.accounts where username = $1", [name]))[0] };
  });
  if (start.blocked) return { ok: false, reason: "slow_down" };

  decoy ??= hashPassword("nobody has this password");
  const matches = await passwordMatches(password.slice(0, 200), start.account?.password_hash ?? await decoy);
  if (!start.account || !matches) return { ok: false, reason: "no_match" };

  const token = randomBytes(32).toString("base64url");
  await db.tx(async (q) => {
    await q("delete from fickle.sign_in_failures where key = $1", [keys[0]]);
    // It was right, so it doesn't count against a network that several people may share.
    if (keys[1]) await q("update fickle.sign_in_failures set failures = greatest(0, failures - 1), blocked_until = case when failures - 1 >= $2::int then blocked_until end where key = $1", [keys[1], FREE_TRIES_PER_NETWORK]);
    await q("delete from fickle.sessions where expires_at < now()");
    await q("insert into fickle.sessions (token_hash, account_id, expires_at) values ($1, $2, now() + $3::int * interval '1 day')", [hashToken(token), start.account!.id, SESSION_DAYS]);
  });
  return { ok: true, token, accountId: start.account.id };
}

export interface Account {
  id: string; username: string; firstName: string; role: "tester" | "internal";
  consentVersion: string | null; onboarded: boolean;
}
export async function accountForToken(db: Db, token: string): Promise<Account | undefined> {
  const [a] = await db.tx((q) => q<Account>(`select a.id, a.username, a.first_name as "firstName", a.role, a.consent_version as "consentVersion", a.onboarded_at is not null as onboarded
    from fickle.sessions s join fickle.accounts a on a.id = s.account_id where s.token_hash = $1 and s.expires_at > now()`, [hashToken(token)]));
  return a;
}
export const signOut = (db: Db, token: string) => db.tx((q) => q("delete from fickle.sessions where token_hash = $1", [hashToken(token)]));

/** A password that is easy to read aloud and type, with about 77 bits of randomness. */
export function randomPassword(): string {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789"; // no look-alikes
  const pick = () => { for (;;) { const b = randomBytes(1)[0]!; if (b < 248) return letters[b % 31]!; } };
  return Array.from({ length: 4 }, () => Array.from({ length: 4 }, pick).join("")).join("-");
}

/** For the pilot owner, through scripts/tester.ts. Nothing in the app calls these. */
const idOf = async (db: Db, username: string): Promise<string> => {
  const [a] = await db.tx((q) => q<{ id: string }>("select id from fickle.accounts where username = $1", [cleanUsername(username)]));
  if (!a) throw new Error(`there is no account called ${cleanUsername(username)}. Nothing was changed.`);
  return a.id;
};
/** Sets a new password and signs the person out everywhere. */
export async function changePassword(db: Db, username: string, password: string): Promise<void> {
  const id = await idOf(db, username), hash = await hashPassword(password);
  await db.tx(async (q) => {
    await q("update fickle.accounts set password_hash = $2 where id = $1", [id, hash]);
    await q("delete from fickle.sessions where account_id = $1", [id]);
    await q("delete from fickle.sign_in_failures where key = $1", [`name:${cleanUsername(username)}`]);
  });
}
/** Everything stored about one person, for SET-07. Leaves out the password hash and sign-in tokens. */
export async function copyOfData(db: Db, username: string): Promise<Record<string, unknown>> {
  const id = await idOf(db, username);
  return db.tx(async (q) => {
    const tables = await q<{ name: string }>("select table_name as name from information_schema.columns where table_schema = 'fickle' and column_name = 'account_id' and table_name <> 'sessions' order by 1");
    const out: Record<string, unknown> = { account: (await q("select username, first_name, role, consent_version, consent_at, onboarded_at from fickle.accounts where id = $1", [id]))[0] };
    for (const { name } of tables) out[name] = await q(`select to_jsonb(t) - 'account_id' as row from fickle."${name}" t where account_id = $1`, [id]).then((rows) => rows.map((r) => r["row"]));
    return out;
  });
}
/** QLT-12: removes the account and, through the database's own rules, everything that belongs to it. */
export async function deleteAccount(db: Db, username: string): Promise<void> {
  const id = await idOf(db, username);
  await db.tx(async (q) => {
    await q("delete from fickle.accounts where id = $1", [id]);
    await q("delete from fickle.sign_in_failures where key = $1", [`name:${cleanUsername(username)}`]);
  });
}
