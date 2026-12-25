/**
 * Keeps a copy of everything people have saved online.
 *   npm run backup                        saves a copy on this computer, then proves that it can be restored
 *   npm run backup -- restore <file>      shows what restoring that copy would change
 *   npm run backup -- restore <file> yes  puts it back. Everything saved since then is lost, so it takes a fresh copy first
 * The files are called accounts-private-backup-... They hold personal data and are never saved to GitHub. Delete them after the pilot.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { countOf, readBackup, restoreBackup, sameRecords, takeBackup, type Backup } from "../src/server/backup.ts";
import { migrate, openLocal, type Db } from "../src/server/db.ts";
import { withOnlineDatabase } from "./online.ts";

const [what, file = "", sure] = process.argv.slice(2);
const says = (b: Backup) => { const n = countOf(b); return `${n.people} accounts and ${n.records} records`; };
const when = (b: Backup) => new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(b.takenAt));

async function save(db: Db): Promise<string> {
  const now = Date.now(), b = await takeBackup(db, now), name = `accounts-private-backup-${new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 19).replace("T", "-").replaceAll(":", "")}.json`;
  writeFileSync(name, JSON.stringify(b), { mode: 0o600, flag: "wx" });
  // A backup that has never been restored is only a hope. This one is, into a temporary database on this computer.
  const spare = await openLocal();
  try {
    await migrate(spare); const saved = readBackup(readFileSync(name, "utf8")); await restoreBackup(spare, saved);
    if (!sameRecords(await takeBackup(spare, now), b)) throw new Error(`${name} doesn't restore correctly. Don't rely on it, and ask for help`);
  } finally { await spare.close(); }
  console.log(`Saved ${says(b)} in ${name}. It was test-restored and matches.`);
  return name;
}

if (what === undefined) await withOnlineDatabase(async (db) => { await save(db); });
else if (what !== "restore" || !file || (sure !== undefined && sure !== "yes")) { console.error("Use: npm run backup, or: npm run backup -- restore <file>"); process.exitCode = 1; }
else if (!existsSync(file)) { console.error(`There is no file called ${file}.`); process.exitCode = 1; }
else await withOnlineDatabase(async (db) => {
  const b = readBackup(readFileSync(file, "utf8")), live = await takeBackup(db, Date.now());
  console.log(`The backup from ${when(b)} holds ${says(b)}. The live site now holds ${says(live)}.`);
  if (!sure) { console.log(`Nothing has changed. Restoring replaces everything online with that backup and signs everyone out. To go ahead: npm run backup -- restore ${file} yes`); return; }
  const before = await save(db);
  await restoreBackup(db, b);
  console.log(sameRecords(await takeBackup(db, Date.now()), b) ? `Restored. If this was a mistake, undo it with: npm run backup -- restore ${before} yes` : `Restored, but people were using Fickle at that moment, so a few records differ. The copy from just before is ${before}.`);
});
