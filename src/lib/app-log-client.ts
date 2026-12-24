import { formatLogMessage } from "./app-log-format";

export function reportClientError(area: string, error: unknown, digest?: string): void {
  try {
    void fetch("/api/diagnostics", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        area: area.slice(0, 80),
        message: formatLogMessage(error),
        digest: digest?.slice(0, 200),
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Reporting a render failure must never cause another one.
  }
}
