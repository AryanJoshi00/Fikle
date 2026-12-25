/**
 * Looks after one tester's account online.
 *   npm run tester -- password tester3    a new password, and signs them out everywhere
 *   npm run tester -- copy tester3        a copy of everything stored about them
 *   npm run tester -- delete tester3 yes  removes them and all their data for good, from the backups in this folder too
 * Passwords and copies go into accounts-private-... files on this computer. They are never printed or saved to GitHub.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { changePassword, cleanUsername, copyOfData, deleteAccount, randomPassword } from "../src/server/accounts.ts";
import { readBackup, withoutPerson } from "../src/server/backup.ts";
import { withOnlineDatabase } from "./online.ts";

const [what, given = "", sure] = process.argv.slice(2), name = cleanUsername(given);
if (!["password", "copy", "delete"].includes(what ?? "") || !/^[a-z0-9_-]{1,64}$/.test(name)) {
  console.error("Use: npm run tester -- password|copy|delete <username>"); process.exitCode = 1;
} else if (what === "delete" && sure !== "yes") {
  console.error(`This removes ${name} and all their data for good. To go ahead: npm run tester -- delete ${name} yes`); process.exitCode = 1;
} else await withOnlineDatabase(async (db) => {
  if (what === "password") {
    const password = randomPassword(), file = `accounts-private-${name}-password.txt`;
    await changePassword(db, name, password);
    writeFileSync(file, `${name}\n${password}\n`, { mode: 0o600 });
    console.log(`${name} has a new password and is signed out everywhere. It is in ${file}. Send it privately, then delete the file.`);
  } else if (what === "copy") {
    const file = `accounts-private-${name}-data.json`;
    writeFileSync(file, JSON.stringify(await copyOfData(db, name), null, 2), { mode: 0o600 });
    console.log(`Everything stored about ${name} is in ${file}.`);
  } else {
    await deleteAccount(db, name);
    let cleaned = 0; const damaged: string[] = [];
    for (const file of readdirSync(".").filter((f) => /^accounts-private-backup-.*\.json$/.test(f))) {
      try {
        const left = withoutPerson(readBackup(readFileSync(file, "utf8")), name);
        if (left) { writeFileSync(file, JSON.stringify(left), { mode: 0o600 }); cleaned++; }
      } catch { damaged.push(file); }
    }
    console.log(`${name} and all their data have been deleted online${cleaned ? ` and from ${cleaned} backup${cleaned === 1 ? "" : "s"} in this folder` : ""}. If you keep backups anywhere else, delete those too.`);
    if (damaged.length) { console.error(`These backups can't be read, so they may still hold ${name}'s data. Delete them: ${damaged.join(", ")}`); process.exitCode = 1; }
  }
});
