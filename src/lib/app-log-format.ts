/** What went wrong, without what you typed: a failed query's message ends with the values it was given. */
export function formatLogMessage(error: unknown): string {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return message.replace(/\s*params:[^]*$/, "").slice(0, 500);
}
