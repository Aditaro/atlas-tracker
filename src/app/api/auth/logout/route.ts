import { NextResponse } from "next/server";
import { SESSION_COOKIE, TWO_FACTOR_PENDING_COOKIE } from "@/lib/session";

export async function POST(request: Request) {
  const response = NextResponse.redirect(new URL("/login", request.url), {
    status: 303,
  });
  response.cookies.delete(SESSION_COOKIE);
  response.cookies.delete(TWO_FACTOR_PENDING_COOKIE);
  // Removes user-specific IndexedDB and stale runtime caches in browsers that
  // implement Clear-Site-Data. The next signed-in user must not inherit data.
  response.headers.set("Clear-Site-Data", '"cache", "storage"');
  return response;
}
