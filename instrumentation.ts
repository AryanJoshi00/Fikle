import type { Instrumentation } from "next";

/** Several parts of one page often fail with the very same error, which should count once. */
const seen = new WeakSet<object>();

/** Next.js calls this whenever a page or request fails on the server (TEC-14). A page that simply doesn't exist isn't an error, so it never comes here. */
export const onRequestError: Instrumentation.onRequestError = async (e, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (typeof e === "object" && e !== null) { if (seen.has(e)) return; seen.add(e); }
  const { noteError } = await import("@/server/note-trouble");
  await noteError(context.routeType === "render" ? "page" : context.routeType === "action" ? "change" : "request", request.path, e);
};
