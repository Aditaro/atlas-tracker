# Atlas low-level design

## Layer rule

Each vertical feature follows:

```text
schema → pure domain logic → shared validation → scoped query
       → route handler → small client interaction → server page
```

- Schemas use UUID PKs, owner FKs and integer minor units for money.
- `src/lib` pure helpers carry time, streak, finance and timer calculations and
  are unit-tested without a browser or database.
- `src/lib/queries` is server-only and owns all user-scoped reads.
- Route handlers authenticate, validate Zod input and write only owned rows.
- Login is two-stage when 2FA is enabled: password → short pending token →
  TOTP/recovery verification → session cookie. A pending token is never
  accepted by `getCurrentUser()` or the app proxy.
- Client components are narrow form/timer boundaries; pages stay server-first.
- `npm run architecture:check` enforces the server-query and browser-portable
  calculation boundaries in CI, so this structure cannot silently drift.
- The production launcher derives a container-only Postgres URL from Compose
  credentials and forwards termination signals to Next; host scripts continue
  using their loopback URL. Its URL resolver has Node-level operational tests.

## Narrow offline habit queue

The first offline-write slice is intentionally isolated from normal server
forms:

```text
Today HabitsCard
  └─ saveHabitLog(payload with UUIDv7 logId)
       ├─ POST /api/habits/log succeeds → server response replaces optimistic data
       └─ fetch has no HTTP response → IndexedDB atlas.offline-habit-outbox.v2.{userId}
                                      └─ latest value wins per (habit, date)

OfflineHabitSync: app open | online | focus | visible
Settings Sync card: explicit Retry sync
  └─ ordered foreground replay → POST /api/habits/log → remove accepted entry
```

- `src/lib/offline-outbox.ts` is browser-portable: it owns the queue record
  type, natural key and last-intent compaction rule.
- `src/lib/offline-outbox-client.ts` owns IndexedDB persistence, one foreground
  flush at a time, a Web Locks API cross-tab lock where the browser supports
  it, and a per-habit/day operation lock shared by direct saves and replay. A
  stale queued tap therefore cannot land after a newer tap for the same day.
- The old global `v1` queue is intentionally discarded on upgrade rather than
  migrated: its account owner cannot be proven. Version two names storage by
  user ID and sign-out requests browser cache/storage clearance.
- `OfflineHabitSync` has no UI and only triggers best-effort foreground flushes.
  `OfflineSyncCard` is the recovery UI: it displays the queue count and lets a
  user retry. Neither claims browser Background Sync or closed-app delivery.
- Received server errors are not queued: only a `fetch` failure with no HTTP
  response is queued. That preserves validation/auth errors as visible errors.
- During replay, network failures and 5xx responses stay queued. A received
  400/404 is removed because it can never become valid; 401/403 is removed and
  prompts the person to sign in again instead of blocking every later change.
- This queue must remain habit-only until another route has a documented,
  server-enforced replay contract. Do not turn it into a generic `fetch`
  wrapper.

## Invariants

- A calendar day is a `YYYY-MM-DD` civil date, never parsed as UTC midnight.
- Derived state (streaks, XP, balances, goal progress) is recalculated from
  events rather than stored as a mutable counter.
- A decision's original question, choice and reasoning are never changed by a
  review; reviews append dated observations. A too-early review keeps the
  decision active, while an evaluative review marks it reviewed.
- Replay-safe writes use a client-generated UUIDv7 record ID or a route-specific
  natural key. The habit queue relies on `(habit_id, date)`; this is not a
  universal idempotency promise for every route.
- Cross-record joins must preserve owner scope; polymorphic tables such as
  note links are scoped through their owning source record.
