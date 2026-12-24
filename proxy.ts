import { NextResponse, type NextRequest } from "next/server";

const dev = process.env.NODE_ENV === "development";
/** Only scripts that carry this visit's secret number may run, so text that slipped into a page never could. */
const contentRules = (nonce: string) => [
  "default-src 'self'", `script-src 'self' 'nonce-${nonce}'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:", "font-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

/**
 * Runs before every page. It remembers the address, so that signing in returns to it (NAV-05), and sets the content rules.
 * Who may see what is decided later, on the server, in src/server/app.ts.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers), rules = contentRules(btoa(crypto.randomUUID()));
  headers.set("x-fickle-path", request.nextUrl.pathname + request.nextUrl.search);
  headers.set("Content-Security-Policy", rules); // Next.js reads the number from here and adds it to its own scripts
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", rules);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = { matcher: "/((?!_next/|photos/|dishes/|favicon.ico|icon|app-icons/|apple-icon|manifest.webmanifest).*)" };
