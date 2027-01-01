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

- This is an early version made by one person. In Settings, Backups, switch on a daily copy to Google Drive, or save a backup file now and then.
- Read the [privacy page](docs/PRIVACY.md), which covers what Atlas keeps, where, and the risks, and the short
  [terms of use](docs/TERMS.md). Both are in Settings too.
- Atlas is for your own records. It is not medical, nutrition, financial or investment advice.
- Your data lives only on your phone. Uninstalling Atlas deletes it, so save a backup first.
- Backup files are not locked with a password. Keep them somewhere private.
- To update, tap the button in Settings, Updates. Atlas can also do it by itself, once you switch that on. Or install a
  newer `atlas.apk` over the old one. Your data stays either way.
- To check your download, compare its SHA-256 with the one on the release page.

## What it does

- **Money:** one screen. Log in one line, like "groceries 975 from salary #home". Save your salary, investing,
  subscriptions, bills and wish list as a monthly plan, and it says what is free to spend. Set a budget for each
  thing you care about, see how your investments are doing, and mark regular payments with one tap. See what you
  spent by category, tag or shop, and keep a wish list that says when you can afford each thing. Imports bank CSV files.
- **Habits, goals and challenges:** counted for you from what you log, or followed with plain notes when
  there is no number, with optional reminders. A habit can say when it happens, like "After I brush my teeth".
- **Projects:** put the tasks and goals that belong together in one place, log what you do on them, and see how far along
  you are and what is next.
- **Fitness and food:** each opens on what you saved. Pick a routine and tap "Do it", or tap "Track workout" for
  anything else, with a weight and reps for every set. See which muscles you trained this week on a body figure. Keep recipes, and tap "Track food" for meals and daily totals. Imports from Hevy, Strong and FitNotes.
- **Levels and rewards:** a new opponent on Home each day, whose health falls as you do your habits, tasks and
  challenge rules. Do every habit due that day and you keep its piece.
- **A story, if you want one:** three original tales to choose from. Chapters open as the weeks go by, and your habits
  wear down the boss at the end of each part, in pixel art.
- **Moments:** a full-screen scene for a streak, a finished challenge, a goal reached and more. One switch turns them off.
- **Home and calendar:** put the sections you want on Home, in your order. See your calendar by day, week or month.
- **Everything else:** tasks, calendar, journal, notes, lists of things worth keeping with links and pictures, photos in sets that show a change over time, hobbies, a study timer, and a list of
  what you watch and read. Finished things move to Storage after a while, and nothing in it is deleted.

The app you download contacts no outside service, with two exceptions: GitHub, when you check for an update or let Atlas
do it, and the page of a link you add to a list, once, for its title and picture. If you switch on the daily copy, Atlas
hands your backup to the file you picked, and the app that owns it, such as Google Drive, sends it on. If you run your own copy, you can switch on importing from AniList with
`ANILIST_URL` in `.env`: read [their terms](https://docs.anilist.co/guide/terms-of-use) first, since they limit use in
anime list apps.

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
docker compose --profile app up -d --build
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

Atlas's code is under the [MIT licence](LICENSE), and anything you contribute comes in under it too. Quotes, names and
third-party parts keep their own terms. Atlas is not affiliated with or endorsed by AniList, Hevy, Strong, FitNotes,
HealthifyMe or any bank. Third-party material and its licences are in [NOTICE.md](docs/NOTICE.md) and [public/licenses.txt](public/licenses.txt).
