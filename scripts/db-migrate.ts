/** Prepares the online database, or brings it up to date. Safe to run again: each step runs once. */
import { migrate } from "../src/server/db.ts";
import { withOnlineDatabase } from "./online.ts";

await withOnlineDatabase(async (db) => {
  const done = await migrate(db);
  console.log(done.length ? `Database updated: ${done.join(", ")}` : "The database is already up to date.");
});
