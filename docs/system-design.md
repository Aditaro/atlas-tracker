# Atlas system design

Atlas is a self-hosted, single-user-per-deployment personal tracker. Laptop
and phone are clients of the same deployment and Postgres database; they are
not separate databases that need peer-to-peer synchronisation.

```text
Installed PWA / browser (laptop, phone)
        │ HTTPS (Tailscale for private remote access)
        ▼
Next.js 16 server ── route handlers ── Drizzle ── Postgres 17
        │
        └── client-side resilience
             ├── Serwist static build-asset precache (no private responses)
             ├── user-partitioned IndexedDB TanStack Query cache (last seen reads)
             └── user-partitioned IndexedDB habit-check-in outbox (narrow foreground replay)
```

Every module writes owned, dated records. `calendar_items` is a Postgres view
that folds those records into the shared calendar/Today/Stats date axis.
Decisions are intentionally outside that view: they interpret the activity
record rather than becoming a second kind of daily activity. Their reviews are
append-only, preserving both the initial rationale and later observations.
Authentication is an HTTP-only signed session cookie; all server pages and
route handlers perform an authoritative user lookup before reading or writing.
When enabled, TOTP adds a separate ten-minute pending-login cookie after the
password check; it becomes a normal session only after a TOTP or unused
recovery code succeeds. TOTP seeds are AES-256-GCM encrypted with a
deployment-owned key; recovery codes are one-way bcrypt hashes.

## Deployment boundary

- Local laptop: browser/PWA connects to `localhost`; Postgres is Docker-bound
  to loopback.
- Laptop + phone: run the Compose app on the laptop/host and expose only the
  app through Tailscale HTTPS. Both devices use one URL and therefore see the
  same Postgres records; refresh or revisit a screen on the other device to see
  a successful write. Atlas does not yet open a realtime socket between them.
- Atlas is not a public multi-tenant SaaS. TOTP, recovery codes and basic
  login/verification rate limits are live; passkeys, session management and
  audit events remain prerequisites for public exposure.

## Sync and offline boundary

Online sync is the normal model: every successful write reaches the one server
database, so laptop and phone do not reconcile separate replicas. The PWA has
one intentionally narrow exception: a Today habit check-in made while the
already-open app loses its network is stored locally, then retried when the
signed-in app opens, regains focus/visibility, comes online, or the user presses
**Retry sync** in Settings. The habit endpoint's unique `(habit_id, date)`
record makes this safe to replay.

This is not background delivery, a generic offline queue, cold offline Today,
or a local data mirror. Other mutations still fail visibly without a connection.
Authenticated pages, RSC payloads and API responses are deliberately never put
in service-worker Cache Storage; sign-out also asks supporting browsers to clear
cache and browser storage before redirecting to login.
The staged extension and its per-endpoint contract requirements are in
[`offline-design.md`](offline-design.md).
