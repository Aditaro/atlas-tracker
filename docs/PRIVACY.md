# Privacy

Last updated 29 December 2026. This covers the Atlas app and code published at
[github.com/Aditaro/atlas-tracker](https://github.com/Aditaro/atlas-tracker) by Aditaro, one person in India.

**In short:** what you write in Atlas stays on your own phone or computer. It is never sent to us. We have no
server, no accounts, no adverts and no tracking, so we can't see, sell, lose or recover your data.

## What Atlas keeps, and where

Atlas keeps what you type, record or import: money, habits, goals, health and body measures, workouts, food,
meditation, journal entries and moods, photos, voice notes, lists, tasks and events. It can include other people, such as a
friend's birthday, so add only what they would be fine with.

- **On Android** it is in the app's private storage. Other apps can't read it. It is left out of Google's cloud
  backup and of phone-to-phone transfer, so move it with a backup file.
- **On a computer** it is in the database you set up. Whoever runs that computer is responsible for it.

Atlas keeps your data until you delete it. Moving something to Storage only hides it from the main lists.

## What leaves your device

Nothing, unless you choose one of these:

- **You update the Android app** (Settings, Updates). Tapping "Check for an update" asks GitHub for the newest version, and
  "Update" asks once more and downloads it. If you switch on "Update by itself" (off to begin with), Atlas does both
  about once a day. Otherwise it never asks. GitHub sees your internet address, like any website, and nothing you wrote.
  [GitHub's privacy statement](https://docs.github.com/site-policy/privacy-policies/github-privacy-statement) then applies to that.
- **You add a link to a list** (Notes, Lists). Atlas visits that page once, there and then, and keeps its title and a small
  picture on your device. The site sees your internet address, the link you pasted and that Atlas asked, like any website
  you open; the picture may come from another site the page names. Nothing else you wrote is sent, there are no cookies,
  and Atlas doesn't go back later. To avoid it, type a name in place of the link.
- **You save a backup or an export.** The file goes where you put it.
- **You switch on a daily copy** (Settings, Backups; off to begin with). You pick one file, such as one in Google Drive, and
  once a day on Wi-Fi Atlas writes its newest backup over it. Android gives Atlas that one file only: it never sees your
  Google account or anything else in Drive. The copy holds everything and is not locked with a password, so whoever can open
  that account can read it. [Google's privacy policy](https://policies.google.com/privacy) applies to what you keep in
  Drive. "Stop" ends it and leaves the file for you to delete.
- **You send feedback.** Your phone's share screen opens with the Atlas version, Android version and phone model
  filled in. You see it before you send it, and none of your entries are in it.
- **You open a link,** such as one you saved. It opens in your browser.
- **AniList search,** which is switched off in the app you download. If someone running their own copy switches it on,
  a search or import sends AniList the words or username typed, and AniList sees the internet address, like any website.
  [AniList's terms](https://anilist.co/terms) then apply to that.

There are no analytics, crash reports or advertising identifiers. Atlas shows its screens with Android's built-in
WebView, which Google supplies and updates. We switch off its usage figures and web address checks inside Atlas.

## Cookies and storage in the browser

Atlas uses only what it needs to work, so there is no cookie banner. None of it follows you anywhere.

| What | Why | How long |
|---|---|---|
| `atlas_key` (phone) | Stops other apps from reaching Atlas | Until Atlas closes |
| `lt_session` (computer) | Keeps you signed in | 30 days |
| `lt_2fa_pending` (computer) | Remembers you between the password and the code | 10 minutes |
| A copy of recent pages and habit ticks | Works offline and opens faster | 7 days, or until sent |
| Unfinished forms and small choices | So a half-written entry isn't lost | Until saved or cleared |

## Permissions on Android

| Permission | Why |
|---|---|
| Internet | The app's screens talk to its own server inside your phone. Also for updates you ask for, links you add to a list, and AniList if it is on |
| Notifications, vibrate, exact alarms, start after a restart | Reminders you set, at the minute you chose, and word that Atlas has updated itself |
| Install apps, see the kind of connection | Updating Atlas itself, only when you tap Update or switch on "Update by itself" |
| Microphone and audio settings | Voice notes, only while you record |

Taking a photo opens your phone's own camera app. Atlas doesn't read your contacts, location, messages or other files.

## Risks to know about

- **Backup files are not encrypted.** Anyone who has the file can read everything in it, journals included.
- **There is no lock inside Atlas.** Anyone holding your unlocked phone can open it. Use a screen lock. The app
  switcher hides Atlas, but screenshots are allowed.
- **Reminders can show names** of habits, tasks and birthdays. Your lock screen settings decide who sees them.
- **If you lose the phone, or uninstall Atlas, the data is gone** unless you saved a backup somewhere else. We can't bring it back.
- **It is an early version,** made by one person. Security problems are possible. Please report them (see below).

## Seeing, moving and deleting your data

- **See or move it:** Settings, then Save a backup file or Export.
- **Delete one thing:** open it and tap Delete. It is removed from the database. Backups made earlier still have it:
  Atlas keeps its own daily backups for a week, inside the app.
- **Delete everything on a phone:** Settings, then Reset Atlas and choose to delete the backups too, or uninstall the
  app. Files you saved elsewhere, a daily copy in Drive among them, are yours to delete.

You don't need to ask us for any of this, because we hold nothing about you.

## The law

We don't collect or receive your personal data, so we don't act as a data fiduciary under India's Digital Personal Data
Protection Act 2023, or as a controller under the GDPR in the EU and UK. Your own use for yourself and your household
is outside those laws. If you host Atlas for other people, you are the one responsible to them. If Atlas ever gets a
server, accounts or analytics, this page will change first and you will be asked before anything is sent.

**Children:** Atlas isn't aimed at children under 18. A parent or guardian should set it up for them.

## Not professional advice

Atlas is for personal records and general wellbeing. It is not medical, nutrition, fitness, financial, investment or
tax advice, and it doesn't diagnose or treat anything. The
[terms of use](https://github.com/Aditaro/atlas-tracker/blob/main/docs/TERMS.md) say more.

## Questions, complaints and changes

[Open an issue on GitHub](https://github.com/Aditaro/atlas-tracker/issues). Issues are public, so leave out personal
details. For a security problem, say only that you found one and we'll arrange a private way to talk. Changes to this
page are listed in the project's history and in the release notes.
