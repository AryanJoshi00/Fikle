import { onlineAddress, openOnline, type Db } from "../src/server/db.ts";

/** Connects a setup script to the online database. The address comes from .env.online, which is never saved to GitHub. */
export async function withOnlineDatabase(work: (db: Db) => Promise<void>): Promise<void> {
  const url = onlineAddress(process.env);
  if (!url) { console.error("The database address is missing. Add DATABASE_URL to a file called .env.online in this folder, then run this again."); process.exitCode = 1; return; }
  const db = await openOnline(url, process.env["DATABASE_CA"]);
  try { await work(db); } catch (e) {
    // The message only: a full error could include the address and its password.
    console.error(`Stopped: ${e instanceof Error ? e.message.replaceAll(url, "the database") : "unknown problem"}`); process.exitCode = 1;
  } finally { await db.close(); }
}
