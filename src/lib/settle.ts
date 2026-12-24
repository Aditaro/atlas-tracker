/**
 * Resolve a data load to its value, or null if it throws. Lets a dashboard
 * render the sections that worked instead of failing as a whole. The failure is
 * logged server-side with its label so it is never silently swallowed.
 */
import { logError } from "./app-log";

export async function settle<T>(label: string, load: Promise<T>): Promise<T | null> {
  try {
    return await load;
  } catch (error) {
    console.error(`[section:${label}] failed to load`, error);
    try {
      void logError(label, error).catch(() => {});
    } catch {
      // A logging failure cannot change the section's fallback.
    }
    return null;
  }
}
