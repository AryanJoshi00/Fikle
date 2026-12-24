"use client";
/** The last resort, when even the page frame fails. Uses no shared parts, in case they are the cause. */
export default function Failed({ retry }: { error: Error; retry: () => void }) {
  return <html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", padding: "3rem 1.5rem" }}><h1>Something went wrong</h1><p>Nothing you saved is lost.</p><button type="button" style={{ padding: "0.75rem 1.5rem", fontSize: "1rem" }} onClick={() => retry()}>Try again</button></body></html>;
}
