"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * Something only the browser knows (a permission, a saved preference). The server draws `fallback`
 * and the real value takes over straight after, so the first draw always matches and nothing is rebuilt.
 */
export function useClientValue<T extends string | number | boolean | null>(read: () => T, fallback: T): T {
  return useSyncExternalStore(never, read, () => fallback);
}
