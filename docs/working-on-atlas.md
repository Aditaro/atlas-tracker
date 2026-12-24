# Working on Atlas while you use it

How to keep building and patching Atlas without losing the data you are
logging. The short version: **back up before anything that changes the
database, change code on a branch, and let the checks catch you.**

## The safe loop

```
use the app → something is off → note it → fix on a branch → check → back up → ship
```

1. **Note it.** Write what you did and what you expected. The Diagnostics page
   (Settings → Diagnostics, once merged) lists errors the app caught; the rest
   you describe yourself. Keep the note short: *where, what you did, what
   happened, what you wanted.*
2. **Branch.** `git switch -c fix/short-name`. Never edit `main` directly.
3. **Fix with a test.** A bug that is not captured by a test comes back. Unit
   tests live next to the code (`src/lib/*.test.ts`); anything that touches the
   database or an API route goes in `scripts/isolated-integration.ts`.
4. **Check.** `npm run check` (types, lint, architecture, API auth, unit tests).
   For database or route changes also run, in this order:
   ```bash
   npm run build          # the integration test runs the BUILT app, not your source
   npm run test:integration
   ```
   The integration test uses a throwaway database and never touches yours. If
   it fails on something you did not change, rebuild first: a stale `.next`
   once produced a false failure.
5. **Back up, then ship.** `npm run db:backup`, then deploy (below).
6. **Merge.** `git switch main && git merge fix/short-name`.

## Commands you will actually use

| Task | Command |
|---|---|
| Start the database | `npm run db:up` |
| Run the app with hot reload | `npm run dev` |
| Everything before a commit | `npm run check` |
| Full database-backed test | `npm run build && npm run test:integration` |
| Back up everything | `npm run db:backup` |
| Prove a backup works | `npm run db:restore -- backups/atlas-<timestamp>` |
| See what changed | `git status` / `git diff` |
| Look at the data | `npm run db:studio` |

## Things that can destroy your data

Know these before you run them against the database you actually use:

- `npm run db:seed` **deletes all your data** and replaces it with sample data.
- `npm run db:reset` destroys the database volume.
- `npm run db:restore -- <folder> --replace-live-data` overwrites live data.
- A migration that drops or rewrites a column cannot be undone. Always
  `npm run db:backup` first.

`npm run dev` and the running app share one database, so a half-finished
migration you test in dev is applied to your real data. If you are unsure about
a schema change, test it with `npm run test:integration` first: it applies
every migration to an empty throwaway database.

## Changing the database schema

Atlas uses **hand-written SQL migrations** because the generated snapshot chain
is broken (migrations 0006 and 0007 share a parent), so `npm run db:generate`
fails. The runtime migrator reads only the journal and the `.sql` files, so:

1. Add `drizzle/00NN_name.sql` (next number).
2. Add its entry to `drizzle/meta/_journal.json` (`idx`, `"version": "7"`, a
   `when` larger than the previous entry, `tag` = the file name, `breakpoints`).
3. Add the same table or column to `src/db/schema/*.ts` so queries are typed.
4. Separate statements with `--> statement-breakpoint`.
5. Add the integration test assertions for it.

**A CHECK constraint passes when its expression is NULL.** `CHECK (x > 0)` lets
a NULL through. Write `x IS NOT NULL AND x > 0`. This has already bitten twice;
the integration test now tries to violate each constraint.

## Deploying a fix to the running app

The app container serves a built image, so a code change is not live until you
rebuild:

```bash
npm run db:backup
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Pending migrations run before the server starts, and the app only reports
healthy once it can query Postgres. If a migration fails the app stops instead
of serving against an unknown schema; restore from the backup you just took.

## Debugging checklist

- **A page is blank or shows "couldn't load".** One section failed. Run the app
  with `npm run dev` and read the terminal: failed sections are logged as
  `[section:<name>] failed to load` with the real error.
- **A write seems to do nothing.** Open the browser's Network tab and read the
  response body; routes return a specific `error` message and a status (400
  validation, 404 not yours or not found, 409 conflict or a concurrent edit).
- **The numbers look wrong.** Everything derived is recomputed from rows each
  time, so the cause is a row, not a stale counter. Check the underlying table
  in `db:studio`, then the pure function that derives it (usually `src/lib/`,
  with tests next to it).
- **Something works in dev but not in the container.** The container derives
  its own database URL (`db:5432`); host scripts use `localhost:5433`.

## Working with AI help

Claude Code and OpenCode both work in this repo. Two rules keep it safe:

- **Give each one its own branch or worktree** when running in parallel:
  `git worktree add ../atlas-<topic> -b <topic>`, then symlink `node_modules`.
  Never let two tools edit the same files, and never run parallel work that
  adds migrations (they collide on the next number).
- **Review before merging, and rerun the checks yourself.** A tool's report is
  a claim, not a result. In this project the checks have caught real bugs in
  reviewed code (a precision mismatch that made every timer action fail, and
  constraints that accepted NULL).

## What is not built yet

Nothing here
sends data off your machine: no analytics, no telemetry, no third-party error
reporting.
