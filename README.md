# Atlas

One private place for your money, habits, goals, challenges, workouts, food, notes, media and
calendar. It runs entirely on your own phone or computer. There is no account, no analytics and no
server of ours: what you write stays with you.

## Get it on Android

1. On your phone, open [the latest release](https://github.com/Aditaro/atlas-tracker/releases) and download `atlas.apk`.
2. Open the file. Android asks whether your browser may install apps: allow it, then tap Install.
3. Open Atlas and follow the short setup guide.

You need **Android 14 or newer** on a 64-bit ARM phone, which is nearly every recent one. The download is
about 140 MB because Atlas carries its own server and database, so it works with no internet.

**Please know before you rely on it:**

- This is an early version made by one person. Save a backup now and then: Settings, Save a backup file.
- Your data lives only on your phone. Uninstalling Atlas deletes it, so save a backup first.
- Backup files are not locked with a password. Keep them somewhere private.
- Updates are not automatic. Download a newer `atlas.apk` and install it over the old one; your data stays.
- To check your download, compare its SHA-256 with the one on the release page.

## What it does

- **Money:** accounts, salary, bills, subscriptions and SIPs with one tap, budgets, a spending pie by
  category, tag or shop, and a wish list that says when you can afford each thing. Imports bank CSV files.
- **Habits, goals and challenges:** counted for you from what you log, or followed with plain notes when
  there is no number, with optional reminders.
- **Fitness and food:** workouts as notes or sets, routines, recipes and daily totals. Imports from Hevy, Strong and FitNotes.
- **Everything else:** tasks, calendar, journal, notes, daily photos, hobbies, a study timer, a media list
  that can import from AniList, and levels and rewards to keep it fun.

The only outside service it ever contacts is AniList, and only when you search or import there.

## Run it on a computer

You need [Node 20.9 or newer](https://nodejs.org), [Docker](https://docs.docker.com/get-docker/) (running) and git.

```bash
git clone https://github.com/Aditaro/atlas-tracker.git
cd atlas-tracker
npm ci
cp .env.example .env        # then set SESSION_SECRET, for example from: openssl rand -base64 32
npm run doctor              # checks your setup without changing anything
npm run db:up               # Postgres 17 in Docker, on 127.0.0.1:5433 only
npm run db:migrate
npm run user:create         # asks for an email and password: there is no sign-up page
npm run dev                 # http://localhost:3000
```

`npm run db:seed` fills an empty Atlas with six months of made-up data to look around in.
**It deletes everything already there**, so never run it once you have real entries.

To keep it running, use the production setup, which applies database changes before it starts:

```bash
npm run doctor:production   # wants a real POSTGRES_PASSWORD too
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
npm run user:create:container
```

The app and database listen only on your own machine. To reach it from other devices, put HTTPS in front,
for example with `tailscale serve --bg 3000`. Don't put it on the open internet.

| Trouble | Try |
|---|---|
| "That email and password don't match" | Create an account with `npm run user:create`. The same command sets a new password. |
| A crash when you sign in | `SESSION_SECRET` is empty in `.env`. Set it and restart. |
| The database won't start | Something else uses port 5433. Change `POSTGRES_PORT` and `DATABASE_URL` in `.env`. |

### Backups

`npm run db:backup` writes a checked backup to `backups/`. `npm run db:restore -- backups/<folder>` proves it
works in a scratch database without touching your data. `npm run backup:phone` writes a file the Android app
can restore, which is how you move from a computer to a phone.

## Build the Android app

`android/build.sh` lists the tools it needs. After `npm run build`, `android/build.sh assembleDebug` makes a test
copy that installs beside the real one. Release builds need your own signing key.

## For developers

```bash
npm run check               # types, lint, boundaries and unit tests
npm run build && npm run test:integration
npm run test:e2e            # simulated journeys through the whole app
```

Next.js, TypeScript, Drizzle and Postgres (PGlite on the phone). Start with
[how data flows](docs/data-flow.md), [the system design](docs/system-design.md) and
[the Android design](docs/android-design.md). Totals, streaks and progress are always worked out from what
you logged, never stored, and money is whole paise or cents, never decimals.

Atlas is under the [MIT licence](LICENSE). Third-party material and its licences are in [NOTICE.md](NOTICE.md) and [public/licenses.txt](public/licenses.txt).
