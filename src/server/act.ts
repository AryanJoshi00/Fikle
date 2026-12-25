import "server-only";
import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { contextIf } from "./app.ts";
import { noteFailedChange } from "./note-trouble.ts";
import { UserError, type Ctx } from "./service.ts";
import type { Result } from "../ui/result.ts";

/**
 * Wraps every change. Checks who is asking, turns known problems into plain messages,
 * and keeps the details of unknown ones on the server.
 */
export async function act<T>(work: (x: Ctx) => Promise<T>, o: { ready?: "onboarded" | "agreed" | "signed_in"; refresh?: boolean } = {}): Promise<Result<T>> {
  try {
    const x = await contextIf(o.ready ?? "onboarded");
    if (!x) return { ok: false, signedOut: true, message: "Please sign in again." };
    const value = await work(x);
    if (o.refresh !== false) refresh();
    return { ok: true, value };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return { ok: false, message: e.message };
    // The error itself is logged, never what the person sent.
    console.error("Action failed:", e instanceof Error ? `${e.name}: ${e.stack?.split("\n").slice(1, 4).join(" ").trim()}` : "unknown");
    await noteFailedChange(e);
    return { ok: false, message: "Something went wrong. Your change wasn’t saved." };
  }
}
