# Changelog

What changed in each version, newest first. Versions follow [Semantic Versioning](https://semver.org).

## Unreleased

## 0.9.0 (2026-12-28)

### New

- **Update with one tap.** Settings, Updates has one button: it checks for a new Atlas, shows the download, and installs it. If Android needs your permission first, Atlas takes you there and goes on with the update when you come back. It works with automatic updating off. With "Update by itself" on, Home tells you when a new version is ready.
- **Lists, inside Notes.** Keep favourite watches, books or anything else, with a link, a picture and a note. Paste a link and Atlas visits that page once to get its title and picture. If it can't, the link is still saved and you can name it yourself.
- **Every set can have its own weight and reps**, with as many sets as you like. "Add set" copies the last one. You can still just write it: `Bench press 2x8 60kg, 1x6 65kg` or `Pull ups 10, 8, 6` both work, and pounds do too.
- **See the muscles you trained.** Fitness opens with a picture of your body, coloured by this week's work, and each finished workout shows its own.
- **Ideas live in folders.** Raw, Exploring, Shelved and Built sit side by side like folders on your home screen. Choose a status as you write an idea down, edit it later, and see when you last changed it.
- Atlas opens with its helmet, a line that moves while it loads, and a different quote each time.
- Settings, Reminders can send you a test, says when each reminder comes next, and tells you if Android is blocking them.
- You can delete a finished workout. Your records are worked out again without it, and you keep the XP.

### Changed

- Picking a time is all it takes to set a reminder. You can see what is set, change it or switch it off.
- A short message says when something is saved, deleted or went wrong, and buttons grey out while they work.
- On most pages, edit, archive and delete are icons beside the title. Before deleting, Atlas names the thing and shows the start of what you wrote.
- Lists to choose from, dates and times match Atlas, in light and dark. Suggestions are buttons you tap, not a see-through list.
- Page titles are smaller, with less empty space above them.
- A habit's page shows only the days since you started it.
- Home has a new line when you open Atlas, not one a day. Tap the day's opponent to open Levels.
- Adding a book, film or show: pick the type and type the title in any order, then tap Add.
- Birthdays and anniversaries use one date box, with a tick for when you don't know the year, and you can edit them.
- Photos show the moment you take them, and appear in your grid as soon as they are saved.
- Workouts you write count towards the weight you've lifted, on Fitness and in Stats.
- The very first start is quicker, because Atlas brings its empty database along instead of building it on your phone.
- The privacy page says what a website sees when you add its link.

### Fixed

- Back works on older Android phones: it closes an open box, goes back a page, then Home, and only then leaves.
- Reminders come at the minute you chose, with Atlas open or closed. A repeating task keeps its reminder after you tick it off, and one set for certain days shows only on those days in the calendar.
- You can pick your Hevy, Strong, FitNotes or bank file whatever your phone calls it. Hevy exports in pounds and miles come in right.
- Strong files that use semicolons come in, warm-ups are marked as warm-ups and rests aren't counted as sets. Times in FitNotes files are read. If a file doesn't say kg or pounds, Atlas tells you.
- When Atlas can't delete something, it says why.
- When you beat the day's opponent, the fallen piece no longer covers the words.

## 0.8.0 (2026-12-26)

### New

- **Projects**, in Track and on Home. Give one a name and a deadline, put tasks and goals in it, new or ones you already have, and log what you do. The bar fills as they get done.
- Atlas can update itself. Switch it on in Settings, Updates: it looks for a new version about once a day, while your phone is idle and on Wi-Fi. "Check now" does it straight away.

## 0.7.0 (2026-12-25)

### New

- Tap a photo to see it full size with its caption, and swipe for the next one.

### Fixed

- On a computer, "Take photo" now opens your camera. It used to open the file picker.
- Calendar events have the same Take photo and Choose photo buttons as Daily photo.

## 0.6.0 (2026-12-25)

### New

- **Summary** in Review, in place of Overview: what you've done today, this week, this month, this year or since you started.
- **The plus is yours to arrange.** Tap Choose to pick shortcuts for its top row and move each part up or down, as well as hide what you don't want.

### Changed

- Atlas asks before deleting in its own small box, with Cancel and Delete. The browser's pop-up, with the page's address on it, is gone.
- If you run Atlas on a computer: start it with `docker compose --profile app up -d --build`. The two Docker files are now one. Your data stays where it is.

## 0.5.1 (2026-12-25)

### Changed

- Food has a "+ Recipe" button beside your recipes, and Fitness a "+ Routine" button beside your routines.

- Exercises are suggested as you type them in a routine, with the muscle each one works.
- Atlas shows the muscles you worked while you write a workout, in your history and on the muscle map.

### Fixed

- The exercise list was empty on a new install. It now comes with Atlas, and updating fills it in.
- Exercise search finds words in any order, so "db curls" finds dumbbell curls.
- A SIP that wasn't tied to an investment now starts one when you mark it invested, so it counts in what you have put in.

## 0.5.0 (2026-12-24)

### New

- **Money is one screen.** Type what happened in one line, like "groceries 975 from salary #home", and it reads the amount, where it came from and the tags.
- **A monthly plan.** Save your salary, investing, subscriptions and bills, and what you keep for the wish list. Atlas says what is free to spend.
- **Budgets by name.** Set aside an amount each month for anything, like protein, and watch what is left.
- **Investments.** Log what you put in, see it month by month, and type in what it is worth now to see if you are up or down.
- **A daily opponent on Home.** Its health falls as you do your habits, tasks and challenge rules. Do every habit due that day and its piece is kept on Levels.
- **Food opens on your recipes.** Tap "Track food" to log what you ate.
- **Fitness opens on your routines.** Each exercise has sets, reps or seconds, and kg. Tap "Do it" to start from one, or "Track workout" for anything else.
- **Habits can say when they happen,** like "After I brush my teeth".
- **Storage.** Finished tasks, goals, challenges and ideas move there after 30 days. Change the number of days in Settings, or turn it off. Nothing is deleted.
- **Media is plain title boxes,** grouped by type. Cover pictures are no longer saved to your phone.

### Privacy

- **A privacy page and short terms of use,** in Settings and on GitHub: what Atlas keeps, where, and the risks to know about.
- Deleting a note or journal entry now really deletes it. Before, it was only hidden, and entries deleted in older versions are still kept hidden.
- Reset no longer leaves the old database behind, and used camera shots are cleared away.
- Atlas is now left out of phone-to-phone transfer as well as cloud backup. Move your data with a backup file.
- Error reports in the log no longer contain what you typed.
- AniList search is off in this download until AniList agrees to it. Titles you already have stay, and you can add more by name.

### Fixed

- A part-done habit no longer counts as a full day towards a goal, and no longer silences its reminder.
- Money added after an investment's last value no longer shows as a loss.
- With two payments overdue, you can mark the second one straight after the first.
- A changed amount on a bill is used even if you close the row before marking it.
- Decisions saved in earlier versions are now in Notes, with their reviews.
- Old media progress, like "ep 12/24", is carried into the counter.
- Importing from AniList again no longer clears dates you typed, and editing a finished title no longer fills in today's date.
- Tapping twice when adding a title by name no longer adds it twice.
- Renaming a measure no longer splits its history.
- Deleting a habit for good keeps its XP in the right area, and days with logged food now earn Body XP.
- Goals that count hobby sessions now say sessions, not hours.
- Changing a bill's amount in the plan now changes the payment waiting to be marked.
- Notes show their headings, lists and tables.
- An unsaved new workout no longer comes back with a wrong warning.
- The data export leaves out goal notes unless you include journals, and now has your minimum balance ticks.

## 0.4.0 (2026-12-24)

The first public version. It was tagged `v0.4`.
