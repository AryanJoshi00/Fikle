/**
 * Creates the pilot accounts online: 10 testers and 2 admins, each with a random password (ACC-01, ACC-02).
 *   npm run accounts:create -- Asha Ben Chitra ...
 * Names are first names or nicknames, in order; any left out are called "Tester 1" and so on.
 * Usernames and passwords go into accounts-private.csv on this computer only. They are never printed.
 */
import { existsSync, writeFileSync } from "node:fs";
import { createAccount, randomPassword, type NewAccount } from "../src/server/accounts.ts";
import { withOnlineDatabase } from "./online.ts";

const FILE = "accounts-private.csv", TESTERS = 10, ADMINS = [["aj", "AJ"]] as const;
const names = process.argv.slice(2).map((n) => n.trim().slice(0, 40));
const accounts: NewAccount[] = [
  ...Array.from({ length: TESTERS }, (_, i): NewAccount => ({ username: `tester${i + 1}`, firstName: names[i] || `Tester ${i + 1}`, password: randomPassword(), role: "tester" })),
  ...ADMINS.map(([username, firstName]): NewAccount => ({ username, firstName, password: randomPassword(), role: "internal" })),
];
const cell = (s: string) => `"${s.replaceAll('"', '""')}"`;

if (names.length > TESTERS) { console.error(`Give at most ${TESTERS} names, one for each tester.`); process.exitCode = 1; }
else if (existsSync(FILE)) { console.error(`${FILE} already exists, so accounts were probably created before. Move it somewhere safe first.`); process.exitCode = 1; }
else await withOnlineDatabase(async (db) => {
  const taken = await db.tx((q) => q<{ username: string }>("select username from fickle.accounts where username = any($1::text[])", [accounts.map((a) => a.username)]));
  if (taken.length) throw new Error(`these accounts already exist: ${taken.map((t) => t.username).join(", ")}. Nothing was changed.`);
  // Written first, so a password can never exist online without a record of it here.
  writeFileSync(FILE, ["username,first name,password", ...accounts.map((a) => [a.username, a.firstName, a.password].map(cell).join(","))].join("\n") + "\n", { flag: "wx", mode: 0o600 });
  for (const a of accounts) await createAccount(db, a);
  console.log(`${accounts.length} accounts created. Their passwords are in ${FILE}. Send each person only their own, privately, then move the file somewhere safe.`);
});
