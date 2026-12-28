# openGym — what it is, what's worth taking, what it costs

Notes from reading [gitlab.com/DuarteSantos8/opengym](https://gitlab.com/DuarteSantos8/opengym)
end to end (227 commits, AGPL-3.0, ~19 MB checkout) against Atlas's own schema.

The short version: **its architecture is not worth copying and its training
model is.** openGym is a React SPA over a Node server that stores one JSON blob
per user; Atlas is Next.js over normalised Postgres. Nothing ports by
copy-paste. But openGym has spent 227 commits working out *what a set is*, and
Atlas's `src/db/schema/fitness.ts` — written before any of Fitness existed —
turns out to be missing about seven load-bearing distinctions that it found.

---

## 1. How openGym is built

```
frontend/  React 19 + Vite + React Router + Zustand    ← all the logic lives here
api/       Node, no framework, 2 dependencies          ← a dumb blob store
web/       nginx: serves the built app, proxies /api   ← one origin, for passkeys
```

**The server does almost nothing.** `api/server.js` handles WebAuthn passkeys,
push notifications, and `GET/PUT /api/data` — where the PUT body is *the user's
entire state object*. Storage is `./data/state-<user>.json`. There is no
database.

**The client holds everything in one object, `S`:**

```js
S = { unit, restSec, theme, ...settings,
      bodyweight: [], routines: [], week: {}, dayPlan: {},
      exWeights: {}, workouts: [], active: null, customEx: [] }
```

Zustand's `update(mut)` clones `S`, mutates the clone, writes it to
localStorage, and debounces a full-state `PUT` to the server 1.5s later
(`frontend/src/store/useStore.js`). Sync is last-write-wins over the whole blob.

**Consequences, good and bad.** It makes offline trivial — the client already
has all the data, and the server is optional. It makes the calculation layer
pure and testable, which is where the value is. It also means there are no
queries, no partial loads, no concurrent editing, and the whole history is
re-uploaded on every set you tick. At one user and a few MB that is fine. Atlas
already made the other choice, and correctly.

### Where the value actually sits

`frontend/src/lib/` — ~6,700 lines of dependency-free functions with vitest
files beside them. Nothing in it imports React or the store:

| File | LOC | What it knows |
|---|---:|---|
| `history.js` | 430 | mode/per-side/bodyweight resolution, set building, prefill, volume |
| `recovery.js` | 365 | per-muscle fatigue and strength-retention decay |
| `plan-share.js` | 289 | export/import a weekly plan; printable PDF |
| `progression.js` | 278 | the four progression policies, stalls, deloads |
| `muscles.js` | 262 | free-text muscle names → 18 drawable muscles; training load |
| `import-csv.js` | 539 | FitNotes / Strong / Hevy / Apple Health importers |
| `effort.js` | 140 | RIR ⇄ RPE, effort aggregation |
| `onerm.js` | 83 | estimated 1RM |
| `workout-model.js` | 74 | what phase and mode a set row is |

The tests are roughly as large again (`progression.test.js` 525,
`recovery.test.js` 505, `history.test.js` 686). This is the part of the project
that took the thinking.

---

## 2. The one structural idea worth adopting

> **The log is what happened. The next prescription is *derived* from it, every
> time it is needed.**

Nothing writes a counter back into a finished workout. There is no
`sessions_since_deload` column, no `current_target_weight` field. `progression.js`
recomputes from history on every read. The comment in the file says why:

> changing a policy — or fixing a mistyped set — immediately produces the right
> next target, with no stored counters to drift out of sync.

The second half of that idea is reading a session **honestly**:

| What you did | How it reads |
|---|---|
| Set ticked, reps ≥ target | hit |
| Set ticked, fewer reps | **miss** — you logged what you got |
| Set never ticked | **miss** — it was not performed |
| Fewer sets than prescribed | **miss** |

Only "every work set hit" advances the load. A session that fell apart can
never look like a success. Warm-up rows are filtered out before any of this
runs, so an unticked warm-up can't poison the verdict forever.

This suits Atlas exactly: it's a pure function over rows we already store, it
needs no new mutable state, and it survives the offline outbox replaying writes
out of order.

---

## 3. Model distinctions Atlas's schema is missing

`src/db/schema/fitness.ts` is already close — `set_kind` has `warmup`,
`exercise_kind` has `cardio` and `duration`, `workout_sets` carries
`distance_m` / `duration_s` / `rpe`. These are what it doesn't have.

**mode, per routine entry** — `reps` (w × r) / `time` (a held duration, possibly
loaded) / `cardio` (duration + speed). Atlas infers this from `exercises.kind`,
which is one level too coarse: a plank filed as `strength` can't be logged by
time, and openGym's own comment records that before this existed a farmer's
carry could only be timed by misfiling it under cardio.

**phase — warmup vs work.** Atlas has the enum value and nothing reads it. The
rule that makes it worth having: a warm-up must not touch estimated 1RM, must
not count toward progression, must not register as fatigue — while still being
a row you tick in the session. And a weight change cascades down rows sharing a
phase, not across the divide.

**The prescription snapshot.** When a workout is finished, openGym stores
`entry.target` — what was prescribed *at that moment*. Without it, progression
judges last month's session against this week's routine, so editing a routine
retroactively rewrites history's verdict. openGym learned this the hard way:
sessions logged before v1.2.2 have no target, and there's a documented fallback
so long-standing users aren't greeted with "missed reps 11 sessions running,
deload".

**per-side.** Lunges and single-arm rows log the *total*; the display splits it
("8 per side") and the rep target steps in **twos**, so a target never lands on
a number one side can't have.

**bodyweight.** Push-ups progress in reps, not load — "deload your push-ups to
2.5 kg" is not advice. The subtlety worth copying: the trigger is the **logged
weight being zero**, not a flag on the exercise. A dip done with a belt has a
load to progress and goes back on the normal policies. And rep progression gets
a ceiling: past `repsMax` you add a *set* rather than a rep, up to about six,
after which the honest advice is load or a harder variation — a decision for a
person, not a policy.

**superset group.** Members worked back-to-back with a single rest at the end of
each round, pairable mid-session, and a group of one dissolves itself.

**effort scale per set.** A set carries `rir` *or* `rpe` and is never rewritten,
so switching the setting changes what new sets ask for and nothing else.
Aggregation happens internally in **RIR**, because RIR has a real zero (a set
taken to failure) where RPE's floor of 6 is only a convention. `rpe = 10 − rir`.

---

## 4. The algorithms, in one place

**Estimated 1RM** (`onerm.js`). Epley `w(1 + r/30)` by default, Brzycki
`w·36/(37−r)`, Lombardi `w·r^0.1`. Two good judgement calls:

- **`REP_CAP = 12`.** Above twelve reps an estimate says more about work
  capacity than maximal strength and the formulas diverge by double digits.
  Return `null` rather than print a fantasy.
- **A single rep is not an estimate, it's the measurement** — returned unchanged.

It also reports *which set* produced the estimate, because "142.5 kg from
100×10" is a very different claim from "from 140×1".

**Progression** (`progression.js`). Four policies, chosen per routine and
overridable per exercise:

| Policy | Rule |
|---|---|
| `linear` | Hit every rep in every set → add one increment. Three straight misses → deload |
| `greyskull` | Two straight sets plus a final set to failure. Beat target on that set → up; **double** the target reps → double jump. One failure → 10% reset |
| `double` | Work up through a rep range at one weight. Top of range in every set → weight up, reps back to the bottom |
| `time` | Hold every set for the full duration → target up |

Increment defaults are body-part-aware — 5 kg for squats/deadlifts/rows, 2.5 kg
for everything else (10/5 lb). Deload is ×0.9 **snapped to a loadable multiple
of the step**, with a guard: on small weights the nearest step can round back to
where you started, so a deload that didn't actually reduce anything takes one
step down instead, and never goes below a single step.

Every result carries a `why` — a reason string the UI shows. The file's
justification: *"a suggestion you can't audit is one you stop trusting."*

**Muscle load** (`muscles.js`). The dataset names muscles in free text and isn't
consistent — "shoulders", "deltoids" and "delts" are one thing. ~59 spellings
collapse onto 18 drawable muscles via an alias table; genuinely undrawable
things (hands, ankles, "cardiovascular system") map to `null` and are *dropped
rather than guessed at*. Exercises with only a body part fall back to a weight
map summing to 1, so "upper legs" spreads across quads/hamstrings/glutes rather
than counting triple. A secondary muscle counts 0.4 against a primary.

The measurement choice matters: **load is in effective sets, not kilograms.**
100 kg of leg press against 12 kg of lateral raise says nothing about which
muscle worked harder.

**Fatigue and strength retention** (`recovery.js`). Fatigue is a saturating
stimulus `1 − exp(−stimulus/REF)` decaying on a 36-hour half-life — so it fades
smoothly instead of expiring at a window edge, and a big session raises the
starting level without ever pinning it. Strength retention holds full value for
14 days, then decays on a 28-day half-life to a floor of 0.5. Both are scanned
over 30 days, which is a computational bound rather than a semantic one (20
half-lives puts a session below 1e-6).

**CSV import** (`import-csv.js`). All these apps export the same thing —
one row per set with a date, an exercise name, and some mix of
weight/reps/distance/time — in different dialects. So it reads a column map
built from the *header* rather than fixed positions, which makes a new app a
few header aliases rather than another importer. Verified against real
FitNotes (Android + iOS), Strong and Hevy exports, with a loose fallback for
anything else. Apple Health is handled separately: an XML dump often hundreds
of MB, scanned for body-weight records without building a DOM.

---

## 5. Licensing — the part that constrains everything

Three different licences are in play and they do not agree.

**openGym's own code is AGPL-3.0.** Copying its `.js` into Atlas would make
Atlas a derivative work, and AGPL §13 extends the obligation to network use.
Atlas is private and single-user today, but "and it stays that way forever" is
not a thing to bet the repo on.

The line to hold: **algorithms and rules are not copyrightable; specific
expression is.** Epley's formula is Epley's. "Two straight sets plus an AMRAP,
double the reps for a double jump" is Greyskull's published programme.
Half-life decay is arithmetic. What openGym owns is *how it wrote them down*.
So everything here gets reimplemented in TypeScript against Atlas's relational
model — which is required anyway, since openGym reads
`S.workouts[].entries[].sets[]` and Atlas reads normalised rows through Drizzle.

**The exercise catalogue metadata is MIT** and safe to take. 1,324 exercises
from [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset)
(itself a redistribution of ExerciseDB v1 by AscendAPI). Each record: `id`,
`name`, `body_part`, `equipment`, `target`, `muscle_group`,
`secondary_muscles`, and `instruction_steps` in ten languages. Atlas currently
seeds **27 hand-written exercises** (`scripts/seed.ts:732`), so this is a ~50×
improvement in the library and the thing that makes a muscle map possible at
all.

**The exercise media is NOT usable.** The images and GIFs are © Gym visual, with
ownership disputed between Gym visual and ExerciseDB. openGym ships none of it —
each instance downloads ~140 MB from upstream on first run, with a notice
saying reuse needs your own licence. Atlas plans for a **text-and-diagram**
library, not an animated one.

**Body-map geometry is MIT** — [MuscleMap](https://github.com/melihcolpan/MuscleMap)
by Melih Colpan, shipped as Swift source. Convert from upstream ourselves rather
than lifting openGym's converted JSON, and carry the attribution. (Since 0.9.0 Atlas draws its own figure and
ships none of this.)

Net: a root `NOTICE.md` recording two MIT attributions, and no AGPL exposure.

---

## 6. What Atlas already has that openGym doesn't

Worth stating, because it's why this is a port and not a migration:

- **A real relational schema** with the workout hierarchy already modelled.
- **`calendar_items`** — workouts already union onto the one date axis, and
  `CALENDAR_SOURCE_TO_FAMILY` already maps `workout → body`. A logged session
  will appear on the spine and the calendar with no new code.
- **`metric_series` / `metric_points`** — body weight needs no fitness-specific
  table. openGym has a bespoke `bodyweight[]` array; Atlas's generic pair
  absorbs body weight, resting HR and a LeetCode rating alike.
- **XP and gamification** — `xp_source_type` already includes `'workout'`.
- **Goals and challenges** that can hang off `workout` and `exercise` via
  `source_type`.
- **Client-generated UUIDv7 support and replay-safe natural keys in key write
  paths**, with a future outbox designed around a server-enforced operation-ID
  contract (`docs/offline-design.md`). openGym gets idempotency for free by
  shipping the whole blob; Atlas earns it per endpoint, and the habits endpoint
  proves one safe pattern without claiming universal outbox support yet.
- **Tested date arithmetic** (`src/lib/dates.ts`). openGym does
  `new Date(iso + 'T12:00:00').getDay()` in `effectiveRoutineId`; Atlas has
  `dayOfWeek()`, integer-based and timezone-safe.

---

## 7. A bug this reading found

`exercises_user_name_uq` is a plain unique index on `(user_id, name)`. In
Postgres NULLs are distinct, and the built-in catalogue carries
`user_id IS NULL` — so **the index does not prevent duplicate built-ins**, and
`onConflictDoNothing` never fires for them. `scripts/seed.ts:724` documents the
trap and works around it by looking rows up by name first.

At 27 rows that's tolerable. At 1,324 it isn't. The fix is a partial unique
index:

```sql
CREATE UNIQUE INDEX exercises_builtin_name_uq ON exercises(name) WHERE user_id IS NULL;
```

---

## 8. Roadmap

Ordered read before write.

| Phase | Work |
|---|---|
| 1 | Schema migration + `scripts/import-exercises.ts` (idempotent on `external_id`) + `NOTICE.md` |
| 2 | `src/lib/fitness/*.ts` — pure, tested, **browser-portable** (no `@/db`, no `drizzle-orm`, no `server-only`, no `node:`) |
| 3 | Read screens: `/fitness`, `/fitness/exercises`, `/fitness/exercises/[id]` |
| 4 | Logging: `/fitness/new`, `/fitness/[id]` — prefill, targets with their `why`, rest timer, PR detection, XP |
| 5 | Routines + weekly plan, supersets, per-exercise policy overrides |
| 6 | Muscle map — balance / fatigue / strength |
| 7 | CSV import — Hevy / Strong / FitNotes |

The portability constraint in phase 2 is the one to keep honest, because it's
what lets the phone compute a target at the gym with no signal. It's greppable:

```bash
grep -lE 'from "@/db"|drizzle-orm|"server-only"|from "node:' src/lib/fitness/*.ts
```

## Deliberately not taking

- **Passkeys / WebAuthn.** Atlas has session auth. Not this module's problem.
- **The 12-language i18n layer.** Single user, one language.
- **Full-state PUT sync.** Atlas's outbox design is strictly better.
- **The animated exercise media.** Can't licence it (§5).
- **Push notifications and the admin dashboard.** Multi-user features for an
  app that isn't.
