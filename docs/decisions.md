# Decision ledger

The Decisions lens is where Atlas records a choice before the outcome is
known, then compares the expected outcome with what actually happened. It is
not a chat screen, an activity log, or an AI claim about causality.

## What works

- Create a dated decision with a question, chosen action, context, rationale,
  assumptions, expected outcome and optional review date.
- Revisit it with a dated, append-only review: helpful, mixed, not helpful or
  too early to tell; record the observation and an optional next change.
- See the latest outcome from the Decisions overview and the full original
  reasoning plus review history on the detail screen.
- Link up to 12 owned habits, metric series, accounts, tasks, notes or
  workouts as context, an action, or a review signal. Links are written with
  the decision and cannot point at another user's record.
- All reads and writes are owner-scoped. Dates are validated civil dates; a
  review cannot predate its decision. Client UUIDs make create/review retries
  safe for a future offline outbox.

## Lifecycle

```text
active decision ── helpful / mixed / not helpful review ──► reviewed
       │
       └────────────── too-early review ──────────────────► remains active
```

Reviews never overwrite the original choice or rationale. A future archive
control will hide a decision from the active review queue without deleting its
record or review history.

## Deliberate next steps

- Deterministic evidence cards with date range, sample size and linked
  records. A submitted review should keep an immutable evidence snapshot so a
  later recomputation cannot rewrite the historical conclusion.
- Archive/status controls and decision filters once there is enough data to
  make them useful.

The ledger keeps reflection separate from the calendar and Today spine:
decisions interpret activity but do not create a second activity stream.
