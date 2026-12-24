/** A login return target must always stay inside this application. */
export function safeLoginRedirect(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return "/";
  }
  return next;
}
