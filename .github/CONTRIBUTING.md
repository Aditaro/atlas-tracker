# Contributing

Tickets are [issues](https://github.com/Aditaro/atlas-tracker/issues), grouped into milestones. Each milestone is a
stage named after the version it leads to. Found a bug? Open an issue saying what you did, what happened and what you
expected. Leave out anything personal: issues are public.

## Changing something

1. Branch from `main`: `feat/short-name`, `fix/short-name` or `docs/short-name`.
2. Make the change, with a test. `npm run check` must pass. See [how the code is layered](../docs/system-design.md).
3. Add a line to `docs/CHANGELOG.md` under "Unreleased", in words a user would understand: in "Breaking", "New",
   "Changed" or "Fixed". That decides the next version. If `npm run check` says it has moved, run the command it gives you.
4. Open a pull request into `main`, with "Closes #12" for its ticket. CI must be green before it is merged.

Contributions come in under the [MIT licence](../LICENSE).

## Versions

Atlas follows [Semantic Versioning](https://semver.org). What it promises to keep working is **your data**: an update
over an older version, and restoring an older backup file.

- **1.2.3 → 1.2.4** fixes something. **1.2.3 → 1.3.0** adds something.
- **1.2.3 → 2.0.0** breaks one of those promises.
- **0.x** means early: things may still change between 0.5 and 0.6. It becomes 1.0.0 once the "1.0.0" stage is done.

The version lives in `package.json`, and is always the next one to be released. The Android app reads it from there, and
`npm run version:check` compares it with the changelog on every pull request. A published tag is never moved or reused.

## Releasing

When the last ticket in a stage closes, CI closes the milestone and opens a "Release" issue.

1. On a branch `release/0.6.0`: in `docs/CHANGELOG.md`, put `## 0.6.0 (2026-01-31)` under "Unreleased", above its
   entries, so "Unreleased" is left empty. Open a pull request.
2. Once CI is green, merge it, then tag `main`: `git tag -a v0.6.0 -m "Atlas 0.6.0" && git push origin v0.6.0`.
3. CI checks the tag against the version and the changelog, and drafts the release.
4. Run `npm run build && android/build.sh assembleRelease`, attach the signed `atlas.apk` and its SHA-256, and publish.
   The signing key stays on the maintainer's computer, never on GitHub.
