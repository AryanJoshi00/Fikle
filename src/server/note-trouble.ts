import { headers } from "next/headers";
import { after } from "next/server";
import { getDb } from "./app.ts";
import { describe, keepTrouble, type Source, type Trouble } from "./trouble.ts";

const PATIENCE = 2500;
/** Writes an error down. It never fails and never keeps anyone waiting long, because the database may be what is broken. */
export async function noteTrouble(t: Trouble): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    getDb().then((db) => keepTrouble(db, t)).catch(() => { /* it is still in the hosting service's own log */ }),
    new Promise<void>((done) => { timer = setTimeout(done, PATIENCE); timer.unref?.(); }),
  ]);
  clearTimeout(timer);
}
export const noteError = (source: Source, path: string, e: unknown): Promise<void> => noteTrouble(describe(source, path, e));
/** For a change that failed. Written down after the person has their answer, and never able to spoil that answer. */
export async function noteFailedChange(e: unknown): Promise<void> {
  try {
    const path = (await headers()).get("x-fickle-path") ?? "";
    after(() => noteError("change", path, e));
  } catch { /* the answer matters more */ }
}
