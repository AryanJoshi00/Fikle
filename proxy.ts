import { NextResponse, type NextRequest } from "next/server";

/**
 * Runs before every page. It only remembers the address, so that signing in returns to it (NAV-05).
 * Who may see what is decided later, on the server, in src/server/app.ts.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-fickle-path", request.nextUrl.pathname + request.nextUrl.search);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = { matcher: "/((?!_next/|photos/|dishes/|favicon.ico|icon|app-icons/|apple-icon|manifest.webmanifest).*)" };
