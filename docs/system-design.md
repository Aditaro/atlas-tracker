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
Goals are outside that view: they are worked out from the records. Decisions are
ordinary notes now, so they appear on it like any other note.
Authentication is an HTTP-only signed session cookie; all server pages and
route handlers perform an authoritative user lookup before reading or writing.
When enabled, TOTP adds a separate ten-minute pending-login cookie after the
password check; it becomes a normal session only after a TOTP or unused
recovery code succeeds. TOTP seeds are AES-256-GCM encrypted with a
deployment-owned key; recovery codes are one-way bcrypt hashes.

## How the code is layered

| Layer | Where | What it does |
|---|---|---|
| Screens | `src/app` pages, `src/components` | Show things. A page finds out who is signed in, asks the queries for what it needs and renders it. |
| State | `use-*.ts` hooks, React Query | Hold what changes on screen: what is typed, saving, failed or just saved. |
| Browser client | `src/lib/api-client.ts` | The one way a hook sends a request to the server. |
| Route handlers | `src/app/api` | Validate the input, check the owner, write. |
| Queries | `src/lib/queries` | Every read a page makes, each limited to one user. |
| Database | `src/db` | The tables and the connection. |

Data flows one way. A page reads through the queries and hands the result down
to its components. A tap goes up through a hook, the browser client and a route
handler to the database, and the screen then shows what was saved.

`npm run architecture:check` (part of `npm run check`) fails if a screen imports
the database, sends a request or holds a query itself, or if anything else in
the browser calls `fetch`. Two small files are allowed their own `fetch`: the
offline habit queue, which has to tell "no connection" from "the server said
no", and the error reporter. `npm run api-auth:check` covers the sign-in check
in route handlers.

This follows the same ideas as Android's recommended app architecture: a UI
layer, state holders (hooks here, ViewModels there), one data layer that the
whole app uses, and data flowing one way. It is not an Android app built that
way, though. The Android app is a small Kotlin shell that starts the same web
app on the phone and shows it in a WebView, so there is no Compose, ViewModel or
Room in it, and the layers above are in the TypeScript code
(see [`android-design.md`](android-design.md)).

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
