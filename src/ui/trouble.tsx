"use client";
import { useEffect } from "react";

const told = new Set<string>();
/** Tells Fickle that something broke on this phone (TEC-14). Not for lost connections, and each problem only once per visit. */
export function report(e: unknown): void {
  const x = (typeof e === "object" && e !== null ? e : {}) as { name?: unknown; message?: unknown; stack?: unknown; digest?: unknown };
  if (x.digest || !navigator.onLine) return; // the server has already written down its own errors
  const stack = String(x.stack ?? ""), name = String(x.name ?? "Error"), key = `${name}${stack.slice(0, 500)}`;
  if (/fetch|network|load failed|connection/i.test(String(x.message ?? "")) || name === "AbortError" || !stack.includes(location.origin) || told.has(key) || told.size >= 10) return;
  told.add(key);
  // The message stays here, because it can repeat what someone typed. Lines with the place in the code don't.
  const lines = stack.split("\n").filter((l) => /:\d+:\d+\)?$/.test(l.trim())).slice(0, 12).join("\n").slice(0, 4000);
  void fetch("/api/trouble", { method: "POST", body: JSON.stringify({ name: name.slice(0, 60), path: location.pathname.slice(0, 300), stack: lines }), headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
}
/** Errors that don't break the page, such as a button that does nothing. */
export function WatchTrouble() {
  useEffect(() => {
    const wrong = (e: ErrorEvent) => report(e.error), left = (e: PromiseRejectionEvent) => report(e.reason);
    window.addEventListener("error", wrong); window.addEventListener("unhandledrejection", left);
    return () => { window.removeEventListener("error", wrong); window.removeEventListener("unhandledrejection", left); };
  }, []);
  return null;
}
