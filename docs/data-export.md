# Portable data and analysis package

`GET /api/export?format=json` downloads the versioned Atlas analysis package.
It is the supported handoff for personal analysis and, later, local-model
adapters. It is a read-only snapshot, not an import/restore format yet.

## Privacy boundary

- It is available only to the signed-in owner and uses `Cache-Control: no-store`.
- Password hashes, TOTP secrets, and recovery-code hashes are never exported.
- Markdown notes are included, but journal entries are excluded by default.
  Add `includeJournals=true` only when you deliberately want those entries in
  the package. The same choice covers other private writing: goal notes and
  check-ins, habit slips, voice notes and meditation notes.
- A downloaded package is private data. Review it before giving it to any
  remote provider; prefer a local model whenever that is practical.

## Contract, version 1

The JSON root contains `schemaVersion`, `exportedAt`, a time-zone-aware
`profile`, the journal-selection `options`, `excluded` security material, a
data `dictionary`, and a `data` object of record arrays. Consumers must reject
schema versions they do not understand.

The package includes finance (with the monthly minimum-balance ticks), habits, projects/tasks, notes and note links, calendar events,
metrics, fitness records, nutrition, study sessions, goals, challenges,
decisions and reviews, non-secret preferences, tags, XP history, and cached
insights. Parent and child tables remain separate so IDs such as `decisionId`,
`goalId`, `challengeId`, and `transferGroupId` can be followed without
guessing.

Money remains in minor currency units (for example, `12345` means `123.45` in
a two-decimal currency). Timestamps are ISO strings after JSON serialization,
and date-only fields remain `YYYY-MM-DD`.

## CSV compatibility

`GET /api/export?format=csv` retains the smaller core CSV export for
spreadsheets and simple scripts. It excludes journals, is intentionally not a
complete backup, and neutralises cells that would be spreadsheet formulas.

The Review screen exposes both downloads. Its journal checkbox changes only the
JSON link, making the sensitive inclusion choice visible before the file is
created.
