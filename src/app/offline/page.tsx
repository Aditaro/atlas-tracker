export const metadata = { title: "Offline" };

/** Served by the service worker when a navigation request can't reach the server. */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="font-display text-2xl font-bold">You&apos;re offline</h1>
      <p className="max-w-sm text-sm text-text-secondary">
        Pages you&apos;ve already opened still work. Anything new will load once
        you&apos;re back on your network.
      </p>
    </main>
  );
}
