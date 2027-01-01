# Changelog

What changed in each version, newest first. Versions follow [Semantic Versioning](https://semver.org).

## Unreleased

## 0.12.0 (2027-01-01)

### New

- **More kinds of media:** manhwa, manhua, light novels and web novels, each with its own filter.
- **Episodes and chapters when you add a title.** Put in where you are and how many there are, and Atlas picks the list: planned, in progress or completed. You can choose it yourself too.
- You can change what a title is after adding it.

### Changed

- Importing from AniList, where it is switched on, sorts manhwa, manhua, light novels and web novels by itself. To sort ones you imported earlier, import again and tick "Also update".
- Searching AniList while adding a title is gone. Importing your lists from it stays.

## 0.11.0 (2026-12-29)

### New

- **A look of its own.** Two typefaces, an angular one for titles and big numbers and an easy one for reading. Every colour now comes from Sanzo Wada's *A Dictionary of Color Combinations*, in light and dark, and in each story's look.
- **The plus understands what you type.** "groceries 975 card", "bench 3x8 60kg", "weight 79.4", "read 6", "call the dentist tomorrow": it says what it will save, offers other meanings, and saves with one tap. Undo takes it back. It works on your phone with no internet.
- **Next up, in the plus.** Up to three things most worth doing now, each one tap: what is still open, what is due, and the purchase you make most. Everything else for today is folded underneath. The edge of the plus shows how many of today's habits are done.
- **Tap a measure to see its trend,** over a month, three months, a year or all of it, with your goal's line on it. Drag along any chart in Atlas to read a day.
- **Findings, in words.** Stats, a habit, Spending and Measures open with what they found, such as the day you keep a habit most. With too little to go on, they say nothing.
- **Lists have covers,** made from their pictures or their name.
- **A new body in Fitness,** cut in planes and lit by the work each muscle did. Tap a muscle, or its name, to read it.
- **A daily copy in Google Drive.** Settings, Backups: pick a file once, and Atlas writes its newest backup over it once a day on Wi-Fi, even while closed. No sign-in, and it sees nothing else in your account.
- **Home is yours to arrange.** Choose what's on Home, at the bottom of it and in the setup steps: take sections off, add them and put them in your order. New ones to add: food goals, muscles this week, measures, coming up, and what you're watching and reading. It starts the way it was.
- **Photos in sets.** One a day for each thing you want to see change, such as your face, a room or a plant, each with then and now and a timelapse. Candid holds everything else, as many a day as you like.
- **The calendar by day, week or month.** A week lists each day's events and plans by name, with its habits as a row of marks. Swipe to move along. It starts on the day your week starts, and birthdays are marked too.
- **Full-screen moments.** Seven days in a row draws the seven stars of the Plough, thirty fills the moon, a hundred is a hundred cuts, and a year goes once around the sun. Habits, challenges, goals, new titles, perfect weeks, projects, workouts, solved problems, bosses and new chapters each have their own. A tap moves on. Levels lists yours to watch again, and has the switch.
- **Reminders sound like Atlas:** three robot syllables and the ring of a blade, with a buzz to match. If you had made them silent, they stay silent.
- **Streaks count up** when you open them, and the week's stars fill in one by one.
- **How your investments grew,** as a line beside what you put in, with one strip for where the money is.

### Changed

- Lists look like what they hold: money by day with an icon, the journal by date with its first line, notes as cards, habits with their last seven days beside them.
- Home and Habits fill a habit's ring as you go.
- Money opens with what is left and this month's spending against last month's. Spending shows named bars in place of a pie.
- Track keeps what you use in front, and what you haven't started together at the end of each part.
- Settings, Review, Summary, Levels, Calendar and Tasks are laid out again, with fewer boxes. Everything in them is still there.
- Amounts leave out ".00".
- Every section of a page has its own panel, with its name on a band.
- A challenge shows its day in large numbers and a square for every day, with a knight standing on today. A goal opens with how far along it is. Everything else about them is one tap away.
- The setup guide is written again: where things are, lines you can type, whole examples from the 75 day challenge to running a month on your salary, steps for every part of Atlas, and help when something isn't right.
- The menu is shorter. The research is in the guide, Storage is in Settings, and Hobbies and Projects join once you have one.
- Budgets sorts what you spent without a budget by size. Ideas starts with one box. Study starts at 25 minutes.
- "Change story" is a button at the top of the Story page and shows all three side by side.

### Fixed

- Coming up lists the nearest event first. An all-day one further away used to push it down, or off the list.
- A bank statement that says which way money went in its own column, such as "Dr / Cr", no longer brings spending in as income.
- "12,50" in the plus is twelve and a half, not 1,250.
- Deleting the first of a repeating task no longer takes every other repeat with it, finished ones too.
- A task that repeats monthly from the 29th, 30th or 31st no longer skips shorter months. It uses their last day.
- "Log again" can't save the same purchase twice.
- Money you add to an investment on the day you record its value no longer shows as a loss.
- Measures named in Hindi or any other script can sit side by side, and "79,4" in an imported file is 79.4.
- A bill added just after midnight is no longer overdue at once.
- Bank imports, exports and goals count yen and other currencies without two decimals correctly. Atlas won't switch to a currency that would change what your saved amounts mean.
- One hobby session, or one value recorded for an investment, can be deleted.
- On the phone, Atlas no longer closes itself halfway through downloading an update.


## 0.10.0 (2026-12-29)

### New

- **A story that moves when you do.** Pick one of three original tales from Home or Review. A new chapter opens about once a week, and every fourth ends in a boss with its own pixel drawing. Habits you keep and other things you log wear it down. If it gets away it comes back weaker, and you never lose anything. Each story has its first 12 chapters and 3 bosses so far. You can switch, or turn it off.
- **Atlas wears your story.** Each of the three has its own colours in light and dark, its own skyline beside the greeting, and its own small movements when you tick something off or change page. On the phone, the opening screen follows too. The layout stays the same, and one tap on the Story page brings back the plain look.
- **A sidebar on the phone.** Tap the profile icon at the top of any main page to reach everything: each section, goals and streaks, the guide, settings and About. The bar at the bottom stays. The sidebar on a computer is now arranged the same way.
- **The research.** The studies Atlas's design follows, what each one found in plain words, what Atlas does with it, and a link to read it.
- **About, in Settings.** Your version, what it runs on, and a debug log you can copy into a bug report. It replaces Diagnostics. On the phone it also shows how the last starts and backups went.

### Fixed

- On the phone, Atlas no longer looks up reminders every minute while it is open. Android already keeps them.
- On the phone, Atlas needs about 90 MB less memory while it is open, takes about 25 MB less room, and its database no longer holds on to up to 50 MB more after a busy day.
- Home shows the new day when midnight passes, and a habit changed on another screen, without a restart.
- On the phone, a backup can no longer be spoiled by Atlas closing its own database connection halfway, and the database is tidied once a day.
- Money, Stats and Fitness read far less to show the same thing, and the workout charts load after the page.
- The three stories no longer share the same grey picture when you choose one.
- Small links and tick boxes are easier to hit.
- Page titles are one size everywhere, and every inner page has the same back arrow.
- Goals and challenges show their whole title and use the full width for their description.
- Measures keep each number box beside its name. Names in the note graph no longer cover each other.
- Journal entries show their date in words, and the first date under the workout chart is no longer cut off.
- Settings no longer says reminders can't arrive while Atlas is closed. They can.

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
