"use client";
import { useEffect } from "react";
/** The last resort, when even the page frame fails. Uses no shared parts, in case they are the cause. */
export default function Failed({ error, retry }: { error: Error; retry: () => void }) {
  useEffect(() => { void import("@/ui/trouble").then((t) => t.report(error)).catch(() => {}); }, [error]);
  return <html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", padding: "3rem 1.5rem" }}><h1>Something went wrong</h1><p>Nothing you saved is lost.</p>{/* A link, so that it works even when this page's code can't run. */}<a href="/" style={{ display: "inline-block", padding: "0.75rem 1.5rem", color: "inherit" }} onClick={(e) => { e.preventDefault(); retry(); }}>Try again</a></body></html>;
}
