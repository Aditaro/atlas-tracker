# Atlas on Android: design

Written 2026-12-23, before any Android code. Measured facts are marked **[measured]**; Google's
guidance is linked. Everything else is a judgement, with its reason.

## Goal

Atlas on one person's phone (Android 14 or newer, arm64), working with no laptop, account or network.
In order: **never lose data, keep it private, stay the same app as the laptop, be small and fast.**

## Shape

One Android app, one process:

    Activity (thin Kotlin shell)
      └─ WebView ──http + per-launch secret──► Node ─► Next (the same build as the laptop)
                                                         └─ private Unix socket ─► PGlite ─► app-private storage

| Option | Why not |
|---|---|
| Home-screen app served by the laptop | Needs the laptop on. Still the fallback if this design fails. |
| Native Kotlin rewrite | Two apps to keep in step for ever; discards 800+ tests. |
| Everything inside the WebView, no Node | Would save 123 MB, but the pages render on a server and would all need rewriting. |
| Capacitor, Tauri, React Native | Each adds a framework around one WebView. The Capacitor Node plugin tells new projects not to use it. |

The cost of this choice is size (about 220 MB) and a 123 MB runtime that is a community **prerelease**.
The runtime is one file pinned by checksum, so it can be swapped.

## What happens to data

| Situation | Result | Why |
|---|---|---|
| Leave the app or swipe it away | Everything saved is kept | A save is confirmed only after the database commits |
| Android kills it, even mid-save | Confirmed saves kept; a half-finished save disappears whole | **[measured]** 12 of 12 kills during writes: nothing confirmed was lost, no half-saves |
| Battery dies or the phone crashes | The last moments could be lost, or the database damaged | **[measured]** PGlite never flushes to storage (0 syncs for 50 saves), even with `fsync=on`. See "Durability" |
| Double tap, or a retry after a timeout | One record | The browser picks the id; a repeat is recognised. **Gap:** voice notes and event photos |
| Import the same bank file twice | Only new rows added | Each row is fingerprinted |
| Text typed but not saved | **Lost today** | To fix: keep a draft of notes and journal entries on the device |
| Open the app twice | One database, one owner | Single process, single-instance activity |
| Update the app | Data kept | Same signing key; a backup is taken before the database changes shape |
| Uninstall, or lose the phone | Gone, except for backups | Android deletes app data on uninstall |
| Phone and laptop both edited | They diverge; **nothing merges** | See "Two devices" |

### Durability

PGlite will not flush, so the app does:

1. When the app goes to the background: checkpoint, then flush every database file.
2. Daily, and before every update or import: write a full portable backup to a temporary file, flush it,
   rename it into place, keep the last 7. A half-written backup can never replace a good one.
3. If the database will not open: never delete it. Set it aside and offer the newest backup.

### Backup format

A database dump will not do: PGlite 0.6.4 is **Postgres 19**, the laptop runs **17.10** **[measured]**, and
a dump from a newer version may not load into an older one. A PGlite update can also change its version, and
Postgres cannot open another major version's files. So the backup is Atlas's own: every table as rows, plus
photos and recordings, with row counts, a checksum and the schema version, written and read by the same code
on both devices. It restores into an empty database first, is verified, and only then replaces the live one.
It also ends the laptop's need for Docker to back up. PGlite stays pinned to an exact version.

### Two devices

Import **replaces**, it does not merge. Merging edits safely is a project of its own and was ruled out.
So one device is the main copy: the **phone**. Import shows both sides' last-changed times, warns when it
would overwrite newer data, and backs up first.

## Security

| Decision | Reason |
|---|---|
| Every request must carry a random secret made at each launch, else 403 before Atlas sees it | [Google: don't use localhost ports for sensitive data](https://developer.android.com/privacy-and-security/security-tips), other apps can reach them. A WebView needs a port, so the port must authenticate. |
| Database on a Unix socket in private storage, never a port | It has no password of its own |
| `allowBackup=false` | Google advises it for sensitive apps, and Auto Backup stops at 25 MB, so it would fail silently as photos grow |
| WebView can only open Atlas; other links go to the browser | A page must never load inside a window holding the secret |
| Native calls through an origin-restricted message listener, not `addJavascriptInterface` | [Google's WebView guidance](https://developer.android.com/develop/ui/views/layout/webapps/best-practices) |
| Session and 2FA keys generated on the phone at first launch | The laptop's `.env` must never be in an APK |
| Hidden in the recent-apps preview; debugging off in the daily build | Finances and journals on screen |
| No analytics or remote code | Existing Atlas rule |

## Behaving like an Android app

- **Permissions** (microphone, notifications) asked at first use, with everything else working if refused.
- **Reminders** use exact alarms (`USE_EXACT_ALARM`): inexact ones could come much too late. The app hands Android
  the next one after every save, when it is opened or closed, after a reboot or an update, and when the clock or time
  zone changes; finishing a habit quiets its reminder for the day. Settings, Reminders can send a test the same way.
- **A copy in Google Drive** (`Copies.kt`, off to begin with): you pick one file with Android's own save screen, and once a
  day the newest backup is written over it. No Google sign-in, no key, and Atlas can reach nothing but that file. Drive
  keeps what a file held before for [about 30 days](https://developers.google.com/workspace/drive/api/guides/manage-revisions),
  so one bad copy can be undone. Google's own timers (Apps Script) can't do this: they run at Google and can't reach a phone.
- **Work that comes round by itself** goes through `Daily.kt`: a job class, a line in the manifest, a number and a switch.
  Updates and the Drive copy use it. Anything later, such as a Telegram message with the day's summary, plugs in there.
  A job wakes without Atlas's server, so what it needs has to be written to a file beforehand, as reminders and backups are.
- **No permanent background service.** Nothing needs one, and it costs battery and a constant notification.
- **Back** closes an open box, goes back a page, goes Home, then leaves. Content stays clear of the camera and gesture bar.
  Dark mode follows the phone, or the choice in Settings, and so do the date and time pickers.
- **Photos, CSV import and export** use Android's own pickers, so no storage permission.
- **Start-up** **[measured on a busy laptop]**: about 5 s, and 17 s on the very first run, most of it creating the
  database. So the app now carries an empty one, made at build time with every migration applied (`empty.db`, 3.1 MB,
  see `android/server/empty.mjs`). It is unpacked beside, put on storage, then renamed into place, so being cut off leaves
  no half database; if it can't be used, Atlas makes one as before. Until the server is up, that part alone went from about
  6.7 s to 1.8 s **[measured on a busy laptop, without Next]**; not yet timed on the phone. A reset and a restore use it too.
- **Opening screen** (`Opening.kt`): the helm where Android's own splash shows it, a quote from `src/lib/lines.ts` that
  changes every time, and a moving line, still if animations are off. Pictures in `android/opening/` take the helm's place
  in a personal copy. It lies over the page and fades once the page has drawn. Android's splash, this and the page share one ground colour.
- Offline page caching is off in the app: the server is always local, and a cache could show old pages after an update.

## Signing key

Android accepts an update only from the same key. **Lose it and the only way forward is uninstalling, which
deletes the data.** So: one dedicated key from the first install, kept outside the repository, with a copy off the laptop.

## Stages, and when to stop

| Stage | Done when | Stop if |
|---|---|---|
| 0. Close the gaps | No duplicate uploads; note drafts survive; portable backup restores laptop → PGlite → laptop with equal contents | |
| 1. Prove it on the Pixel | Real pages load; the kill test passes on the phone | Next won't run on the Android Node, start-up stays over 10 s, or Android keeps killing it for memory (**[measured]** about 430 MB on the laptop, 300 MB since Postgres got a 16 MB cache instead of 128) |
| 2. Safe to use | Secret check, private socket, flush on background, daily backups, restore, signing key | Any test loses confirmed data |
| 3. Pleasant to use | Reminders, back, pickers, splash, camera and gesture-bar spacing | |
| 4. Move in | Laptop data imported, counts checked, a week of real use with the laptop copy kept | |

Test data only until stage 2 is finished. If stage 1 fails, the fallback is the laptop-served home-screen
app, and stage 0 is still worth having.
