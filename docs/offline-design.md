# Offline: where we are and what full offline requires

## The honest current state

| Layer | State |
|---|---|
| App shell, JS and CSS | **Cached.** Serwist precaches the build assets. The UI uses system fonts, so there are no bundled web-font files to fetch. |
| Previously-fetched data | **Cached.** TanStack Query persists to IndexedDB for 7 days. |
| Cold offline load of Today | **Unavailable.** Today and More are server components, so they cannot render without the server. Private documents are intentionally not service-worker cached. |
| Habit check-ins in an already-open app | **Queued.** A network-failed Today habit tap is kept in IndexedDB and replayed on the next foreground/online opportunity. |
| Other writes | **Fail.** There is no general queue yet; logging a set at the gym with no signal does not work. |

So today it is "reads what you already opened, plus queued habit check-ins", not
full offline.

## The one thing already right

**Every calculation library is browser-portable** — `streaks`, `xp`, `goals`,
`challenges`, `money`, `dates`, `recurrence`, `ids`, `spine`, and everything
under `fitness/`. None imports the database, Drizzle, `server-only`, or a Node
built-in. That was enforced when they were written and it's verifiable (the
pattern matches the quoted specifier, so prose mentioning `server-only` in a
file header doesn't trip it):

```bash
grep -lE 'from "@/db"|drizzle-orm|"server-only"|from "node:' src/lib/*.ts src/lib/fitness/*.ts
```

The consequence is large: **streaks, XP, goal progress and challenge state can
be computed on the phone against local data, with the same browser-portable
modules protected by `npm run architecture:check` and the normal test suite.
Full offline is a data-movement problem, not a logic rewrite.

The second useful foundation is **partial replay safety**. Critical write paths
already accept a client-generated UUIDv7 record ID, or have a natural database
key: habit and task creation use the supplied ID; food entries use their ID;
habit logs are unique on `(habit_id, date)` and their XP events are unique on
`(source_type, source_id, reason)`. A repeated log therefore converges instead
of stacking XP. This is not yet a universal idempotency protocol: before an
outbox ships, every queued mutation must be inventoried and given one durable
operation identifier that the server actually validates.

---

## Stage 1 — Habit outbox *(implemented, deliberately narrow)*

Today habit check-ins are the first supported offline write. The per-user
outbox stores only the newest intended value for each `(habit, date)`, uses the
endpoint's natural key for replay safety, flushes when the signed-in app opens
or the browser reports `online`, and tells the user how many changes are
waiting. Network and 5xx failures remain queued; permanent HTTP errors are
removed with an explicit status rather than wedging the queue.

The previous global outbox format is discarded on upgrade rather than moved to
an unknown account. Version two is partitioned by signed-in user; Chromium
also uses the Web Locks API to coordinate storage writes across tabs.

It intentionally does not claim Background Sync, cold offline navigation,
fitness logging, finance, notes or any other mutation. Those require a
mutation-specific replay contract before joining the queue.

## Next write-outbox slice *(small, highest value)*

**Store.** An IndexedDB table:

```ts
type OutboxEntry = {
  id: string;            // UUIDv7 — also the sort key, so replay is in order
  url: string;
  method: "POST" | "PATCH" | "DELETE";
  body: unknown;
  operationId: string;  // generated once at interaction time and reused on retry
  createdAt: number;
  attempts: number;
  lastError?: string;
};
```

**Write path.** Every supported mutation goes through one `enqueue()` wrapper
instead of raw `fetch`:

1. Generate the record/operation ID before the first request, then apply the
   optimistic cache update (already the pattern in `habits-card.tsx`).
2. Append to the outbox.
3. Try to send now. On network failure, leave it queued and return successfully
   — the user's action *did* land, locally.

The server contract must use that operation ID — as a supplied row ID, a natural
key, or a persisted idempotency record. Sending an `Idempotency-Key` header is
not sufficient on its own; the server must read and enforce it.

**Flush triggers.** The `online` event, app focus, and the Background Sync API
where it is available. Background Sync is an optional accelerator, not a
correctness requirement: browsers may defer or omit it, so foreground flushes
must always work.

**Ordering.** Strictly oldest-first, and stop on the first failure. Out-of-order
replay is how you get a delete landing before the create it depends on.

**Failure policy.** Retry with backoff. After N attempts, surface it rather than
retrying forever — a permanently failing entry must become visible, never
silently dropped. Show a "3 changes waiting to sync" indicator.

## Stage 2 — Render Today from the cache *(medium)*

Today and More are server components, so a cold offline start shows the offline
page. Fix: make the offline-critical screens client components fed by the query
cache, with server data passed only as `initialData` — the pattern `HabitsCard`
already uses. The server render becomes an optimisation, not a requirement.

Do not do this to every page. Finance history and Stats can reasonably say
"needs a connection".

## Stage 3 — Local mirror *(the real thing)*

Stages 1–2 give you "log anything, see what you've seen". Stage 3 gives you the
whole dataset on the device, with derived values computed locally.

**Likely feasible for a personal data set, but measure first.** A full mirror
needs a real export-size and IndexedDB-budget measurement from representative
data before making storage promises. It is still much smaller in scope than a
multi-tenant sync product.

**Schema requirements** — these are the parts that hurt if retrofitted:

1. **`updated_at` on every syncable table.** Mostly present already.
2. **Tombstones.** Deletes must be recorded, not just applied. Without them a
   row deleted on the laptop silently reappears from the phone's mirror. Either
   soft-delete (`deleted_at`) or a `deletions(table, row_id, deleted_at)` log.
   **This is the single most common thing people forget.**
3. **A monotonic server cursor.** Don't sync on client wall-clock time — clocks
   skew and DST exists. Use a server-assigned sequence, or `updated_at` from
   the server's clock with an id tiebreak.

**Protocol.**

```
GET  /api/sync?since=<cursor>   → { changes: {...}, tombstones: [...], cursor }
POST /api/sync                  → outbox batch, returns per-entry results
```

**Conflict policy.** One user, so last-write-wins is almost always right, and
the natural keys make it converge: a habit log is unique per (habit, date), so
two devices editing the same day agree on one row. The exception is free text —
a note edited on both devices would lose one side under LWW. Either compare
`updated_at` and keep both copies as a conflict, or accept the loss for notes
and say so.

**Derived values.** Recompute client-side with the existing pure libraries.
Nothing new to write.

---

## What I'd actually do

**The first Stage 1 slice is shipped for Today habits.** Extend it only after a
mutation-contract inventory proves that each new write has durable replay
semantics instead of merely accepting an unused request header.

**Stage 2 next**, limited to Today and Habits.

**Stage 3 only if it still feels limiting.** It is a real sync engine with real
edge cases, and most of its value is already delivered by 1 and 2.

**Do not reach for ElectricSQL, PowerSync or CR-SQLite yet.** They address
larger sync systems. Start with the measured personal-data use case and add a
dependency only if the small, explicit protocol proves insufficient.

## Cost on the device

Current storage is the precached app shell, up to seven days of persisted
TanStack Query data, and the small habit-check-in queue. Its size has not yet
been measured on a representative phone, so the release checklist should
record the browser storage estimate shown in Settings, service-worker cache
size and memory while scrolling Today and Stats. Stage 3 should set a
data-retention budget only after that measurement.
