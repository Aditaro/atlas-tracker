"use client";

import { useState } from "react";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { get, set, del } from "idb-keyval";
import { OfflineHabitSync } from "@/components/offline-habit-sync";
import { ReminderPoller } from "@/components/reminders/reminder-poller";
import { DraftOwner } from "@/components/ui/use-draft";

/**
 * Query cache persisted to IndexedDB.
 *
 * The database lives on a server, so opening the app away from the network
 * would otherwise show nothing at all. Persisting the cache means the last data
 * you saw is still there — the app opens and reads offline even though most
 * writes still need a connection (Today habit check-ins have a narrow queue).
 */
const CACHE_MAX_AGE = 1000 * 60 * 60 * 24 * 7;

export function Providers({ children, userId }: { children: React.ReactNode; userId: string }) {
  const [persister] = useState(() => createAsyncStoragePersister({
    storage: {
      getItem: (key) => get(key).then((v) => v ?? null),
      setItem: (key, value) => set(key, value),
      removeItem: (key) => del(key),
    },
    // Cache data must never cross an account boundary on a shared browser.
    key: `atlas.query-cache.${userId}`,
    throttleTime: 1000,
  }));
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Personal data changes only when you change it, so refetching on
            // every focus is wasted work — and wasted battery on a phone.
            staleTime: 1000 * 60,
            // Must be >= the persister's maxAge or restored entries are
            // garbage-collected the moment they're rehydrated.
            gcTime: CACHE_MAX_AGE,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{ persister, maxAge: CACHE_MAX_AGE }}
    >
      <OfflineHabitSync userId={userId} />
      <ReminderPoller />
      <DraftOwner value={userId}>{children}</DraftOwner>
    </PersistQueryClientProvider>
  );
}
