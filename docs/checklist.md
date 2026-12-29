# The checklist

Whatever applies to one part of Atlas usually applies to all of them. This is the one list to go through whenever a
feature is added or changed, or a rule is decided for the whole app.

**How to use it**

1. Changed one feature? Go along its row in both tables.
2. Made a rule for the whole app ("every section in a panel")? Add it as a line or a column here first, then go down it
   feature by feature. It's done when the column is full, not when the first few pages look right.
3. Tick something only after checking it, not after writing it. Leave a gap showing as a gap.
4. When a version ships, empty the second table and start it again.

✓ done and checked, ✗ missing and wanted, · doesn't apply, blank is not checked yet.

## Checked for you

`npm run check` and the browser journeys fail if one of these breaks, so they need no ticks.

- [x] Every page opens, fits a phone and lights the right tab. Every button has a name.
- [x] Every page can be read, light and dark, and used with a screen reader. Pages that need an id in their address, like
      one habit, are not covered: open those yourself.
- [x] The screen only shows, `use-*` files hold state, queries stay on the server, and every API route checks who is asking.
- [x] Every part of Atlas has a row in the first table below (`src/config/modules.test.ts`).

## 1. Is it all there?

| Feature | Change | Delete | When empty | On Home | In the plus | Reminder | Goal can follow it | Guide | Own journey |
|---|---|---|---|---|---|---|---|---|---|
| Habits | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Challenges | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ | ✓ |
| Goals | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ | ✓ |
| Tasks | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Projects | ✓ | ✓ | ✓ | ✓ | · | · | · | ✓ | ✓ |
| Money | ✓ | ✓ | ✓ | ✓ |  | ✓ | ✓ | ✓ | ✓ |
| Fitness | ✓ | ✓ | ✓ | ✓ |  | · | ✓ | ✓ | ✓ |
| Food | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ |
| Measures | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Notes | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ |
| Lists | ✓ | ✓ | ✓ | · | · | · | · | ✓ | ✓ |
| Ideas | ✓ | ✓ | ✓ | ✓ | · | · | · | ✓ | ✓ |
| Media | ✓ | ✓ | ✓ | ✓ | · | · | · | ✓ | ✓ |
| Study | ✓ | ✓ |  | ✓ | · | · | · | ✓ | ✗ |
| Hobbies | ✓ | ✓ | ✓ | ✓ | · | ✓ | ✓ | ✓ | ✓ |
| Meditation | · | ✓ | ✓ | ✓ | · | · | · | ✓ | ✓ |
| Practice | ✓ | ✓ | ✓ | ✓ | · | · | · | ✓ | ✓ |
| Daily photo | ✓ | ✓ | ✓ | ✓ | · | · | · | ✓ | ✓ |
| Voice notes | ✓ | ✓ | ✓ | ✓ | · | · | · | ✓ | ✓ |
| Events | ✓ | ✓ | ✓ | ✓ | · | ✓ | · | ✓ | ✓ |
| Levels | · | ✓ |  | ✓ | · | · | · | ✓ | ✓ |
| Story | ✓ | · | · | ✓ | · | · | · | ✓ | ✓ |

The gaps:

- [ ] Challenges: a running one can't be renamed or have its reason changed. Its rules and length stay fixed on purpose.
- [ ] Study: the focus timer has no journey of its own.

## 2. Has it been looked at? Version 0.11.0

"Panels" is each section in its own bordered panel. "Light" and "340" are pictures at the light look and at 340 px wide.
"Phone" is used by hand in Atlas Test on the Pixel. "Answer" is what was said on the before and after page.

| Screens | Panels | Dark | Light | 340 | Phone | Answer |
|---|---|---|---|---|---|---|
| Home | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| Habits, Challenges, Goals | ✓ | ✓ | ✓ | ✓ |  |  |
| Tasks, Projects, Calendar | ✓ |  | ✓ | ✓ |  |  |
| Money | ✓ | ✓ | ✓ | ✓ |  |  |
| Fitness | ✓ | ✓ | ✓ | ✓ |  |  |
| Food, Measures | ✓ |  | ✓ | ✓ |  |  |
| Notes, Lists, Ideas, Voice notes | ✓ |  | ✓ | ✓ |  |  |
| Media, Photos | ✓ | ✓ | ✓ | ✓ |  |  |
| Study, Hobbies, Meditation, Practice | ✓ |  | ✓ | ✓ |  |  |
| Levels, Story, Stats, Summary | ✓ |  | ✓ | ✓ |  |  |
| Track, Guide, Storage, The research | ✓ |  | ✓ | ✓ |  |  |
| Settings, Reminders, About | ✓ |  | ✓ | ✓ |  |  |
| Welcome, Privacy, Terms |  |  |  |  |  |  |
| The plus and the menu |  |  |  |  |  |  |

## 3. For each change

- [ ] The rules in [design.md](design.md): panels, one focal thing, Wada's colours, plain words, no em dashes.
- [ ] Simpler than before, or at least no harder. Nothing people used went missing.
- [ ] Goals and challenges still do everything they did.
- [ ] Hidden amounts stay hidden wherever money shows.
- [ ] A failed save says so and keeps what was typed. A double tap saves once.
- [ ] Days follow the person's time zone, and amounts follow the currency's decimals.
- [ ] Works with no internet. Anything new that leaves the phone is in [PRIVACY.md](PRIVACY.md).
- [ ] Movement stops when the phone asks for less of it.

## 4. For something with data of its own

1. Its own tables. Every query asks for that person's rows only. The page supplies the id of a new row, so a retry can't
   save it twice.
2. One Zod schema, used by the form and the route.
3. If it belongs on the calendar and the 30-day strip, a `UNION ALL` branch in `calendar_items` with a new
   `calendar_source` value, in a new migration. Never edit a migration that has shipped.
4. Decide out loud: does finishing it deserve a full-screen moment (src/lib/moments.ts), does it earn XP, can a goal follow it, is it in Stats and the Summary?
5. In the JSON export, private writing only when asked for. Backups and Reset pick up new tables by themselves: check the
   row counts.
6. On Home as its own part, so if it fails the rest still loads, and in the list of parts people can choose.
7. In the guide, with steps and an example you can tap.
8. A check in `tests/integration.ts` and a journey in `tests/journeys.spec.ts`.

## 5. For each version

- [ ] Types, lint, layers and unit tests, then the build, database, phone server and browser tests.
- [ ] An old database updates to it with nothing lost.
- [ ] Used by hand in Atlas Test, with the internet off too.
- [ ] [CHANGELOG.md](CHANGELOG.md), the README, the guide and PRIVACY.md say what it does now.
- [ ] No name, email, key or personal picture in what goes public.
- [ ] A backup of the real Atlas first, then the update.
