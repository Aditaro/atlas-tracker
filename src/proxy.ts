import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/**
 * Next 16 renamed `middleware.ts` to `proxy.ts`. Same mechanics.
 *
 * This is an OPTIMISTIC check only — it keeps signed-out visitors from seeing
 * app chrome, and it must stay cheap because it runs on every request. The
 * authoritative check is `requireUser()` inside each page and route handler.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);

  // Already signed in and heading for the login screen — send them home.
  if (session && pathname === "/login") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (!session && pathname !== "/login") {
    const url = new URL("/login", request.url);
    // Come back to where they were aiming once they're in.
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Page navigations only. Everything except:
     *  - /api/*           see below — this one is load-bearing
     *  - /_next/*         (build output)
     *  - /offline         (must render with no session, that's the point)
     *  - /design          (dev-only component gallery, 404s in production)
     *  - static assets and the PWA manifest / service worker
     *
     * API routes are excluded deliberately. Redirecting them would answer an
     * expired-session fetch with a 307 to an HTML login page, which a client
     * cannot distinguish from success — and the offline outbox would replay
     * writes into a redirect. Every route handler authenticates itself with
     * getCurrentUser() and returns a real 401.
     */
    "/((?!api|_next/static|_next/image|offline|design|sw.js|manifest.webmanifest|favicon.ico|.*\\.png$).*)",
  ],
};
