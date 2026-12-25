import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { SUPABASE_CA } from "./supabase-ca.ts";

/** One way to talk to the database, whether it is online or a local copy on this computer. */
export type Query = <R = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<R[]>;
export interface Db {
  tx<T>(work: (q: Query) => Promise<T>): Promise<T>;
  /** Several statements at once, without parameters. Used only for migrations. */
  exec(text: string): Promise<void>;
  close(): Promise<void>;
}

/** Where the online database is. Supabase set up through Vercel calls its shared pool POSTGRES_URL. */
export const onlineAddress = (env: Record<string, string | undefined>): string | undefined => env["DATABASE_URL"]?.trim() || env["POSTGRES_URL"]?.trim() || undefined;

/** Vercel adds notes for other tools to the address. The database would refuse them as unknown settings. */
export function withoutNotes(url: string): string {
  if (!URL.canParse(url)) return url;
  const u = new URL(url);
  for (const note of ["supa", "pgbouncer"]) u.searchParams.delete(note);
  return u.href;
}

/** Supabase's servers can always be verified. Another provider's certificate goes in DATABASE_CA. */
export const certificateFor = (url: string, ca?: string): string | undefined => ca?.trim() || (URL.canParse(url) && /\.supabase\.(com|co)$/.test(new URL(url).hostname) ? SUPABASE_CA : undefined);

/** The hosted database. Works with Supabase or any other Postgres. `given` is the provider's certificate, needed only when it isn't Supabase. */
export async function openOnline(url: string, given?: string): Promise<Db> {
  const ca = certificateFor(url, given);
  const { default: postgres } = await import("postgres");
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  // `prepare: false` is needed for Supabase's shared connection pool.
  const sql = postgres(withoutNotes(url), { prepare: false, max: 5, idle_timeout: 20, connect_timeout: 10, ssl: local ? false : ca ? { ca, rejectUnauthorized: true } : "require", onnotice: () => {} });
  return {
    tx: (work) => sql.begin((t) => work(async (text, params = []) => [...await t.unsafe(text, params as never[])] as never)) as unknown as Promise<never>,
    exec: async (text) => { await sql.unsafe(text); },
    close: () => sql.end(),
  };
}

/** A full Postgres that runs inside the app and keeps its files in one folder. Leave `dir` out for a temporary one. */
export async function openLocal(dir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dir) mkdirSync(dirname(dir), { recursive: true });
  const db = await PGlite.create(dir ? { dataDir: dir } : {});
  return {
    tx: (work) => db.transaction((t) => work(async (text, params = []) => (await t.query(text, params as never[])).rows as never)) as Promise<never>,
    exec: async (text) => { await db.exec(text); },
    close: () => db.close(),
  };
}

/** Runs each new file in db/migrations once, in order. Each file succeeds completely or not at all. */
export async function migrate(db: Db): Promise<string[]> {
  await db.exec("create table if not exists public.fickle_migrations (name text primary key, at timestamptz not null default now()); alter table public.fickle_migrations enable row level security;");
  const dir = join(process.cwd(), "db", "migrations");
  const done = new Set((await db.tx((q) => q<{ name: string }>("select name from public.fickle_migrations"))).map((r) => r.name));
  const fresh = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().filter((f) => !done.has(f));
  for (const f of fresh) {
    if (!/^[\w.-]+$/.test(f)) throw new Error(`Unexpected migration name: ${f}`);
    await db.exec(`begin;\n${readFileSync(join(dir, f), "utf8")}\ninsert into public.fickle_migrations (name) values ('${f}');\ncommit;`);
  }
  return fresh;
}

/**
 * Runs work as one person. The database itself then refuses to read or change
 * anyone else's rows, even if a query forgets to filter (ACC-08).
 */
export const asAccount = <T>(db: Db, accountId: string, work: (q: Query) => Promise<T>): Promise<T> =>
  db.tx(async (q) => {
    await q("select set_config('fickle.account', $1, true)", [accountId]);
    await q("set local role fickle_app");
    return work(q);
  });
