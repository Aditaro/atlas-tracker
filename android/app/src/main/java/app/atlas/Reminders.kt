package app.atlas

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.net.Uri
import android.webkit.CookieManager
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

/**
 * Reminders with Atlas fully closed, and open too. The plan is a small file; Android's alarm service holds only the
 * next moment, wakes this for an instant to show it, and is told the one after. Node never starts.
 */
class Reminders : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        // An alarm, a restart, an update, or the clock or time zone changing: all mean "look again".
        look(context)
        Updates.schedule(context)
    }

    companion object {
        /** Android keeps a channel as it was first made, so the pop-up and then Atlas's own sound each needed a new one. */
        const val CHANNEL = "reminders3"
        /** A phone that was off still shows what it missed: all of today's, and last night's for this long. */
        private const val LATE_MS = 4 * 3_600_000L
        private const val TEST_MS = 10_000L
        private val syncing = Any()
        private val looking = Any()

        private fun file(context: Context) = File(context.filesDir, "reminders.json")
        private fun prefs(context: Context) = context.getSharedPreferences("reminders", Context.MODE_PRIVATE)

        /** Bring the plan up to date from the running server. Call off the main thread. */
        fun sync(context: Context) {
            if (Server.state != Server.State.READY) return look(context)
            // One after the other, so an older answer can't replace a newer one.
            synchronized(syncing) {
                try {
                    val c = URL("${Server.ORIGIN}/api/reminders/plan").openConnection() as HttpURLConnection
                    c.setRequestProperty("Cookie", CookieManager.getInstance().getCookie(Server.ORIGIN).orEmpty())
                    c.connectTimeout = 2_000
                    c.readTimeout = 10_000
                    check(c.responseCode == 200) { "plan ${c.responseCode}" }
                    val text = c.inputStream.bufferedReader().use { it.readText() }
                    JSONObject(text).getJSONArray("items") // never replace a good plan with something unreadable
                    val temp = File(context.filesDir, "reminders.partial")
                    temp.writeText(text)
                    look(context) { check(temp.renameTo(file(context))) }
                } catch (e: Exception) {
                    android.util.Log.e("atlas", "reminder plan failed", e)
                    look(context)
                }
            }
        }

        /**
         * Show what came due since the last look, then set the alarm for the next one. Both go by the same moment, so
         * nothing falls between them. A new plan comes in after showing: a time just set that has passed waits for its next day.
         */
        fun look(context: Context, change: () -> Unit = {}) {
            synchronized(looking) {
                val now = System.currentTimeMillis()
                try { show(context, now) } catch (e: Exception) { android.util.Log.e("atlas", "showing reminders failed", e) }
                change()
                schedule(context, now)
            }
        }

        /** The same road as a real one: this alarm, this receiver, this channel. */
        fun test(context: Context) {
            prefs(context).edit().putLong("test", System.currentTimeMillis() + TEST_MS).commit()
            look(context)
        }

        fun any(context: Context) = items(context).isNotEmpty()

        fun clear(context: Context) {
            synchronized(looking) {
                file(context).delete()
                prefs(context).edit().clear().commit()
                context.getSystemService(NotificationManager::class.java).cancelAll()
                schedule(context, System.currentTimeMillis())
            }
        }

        private fun manager(context: Context): NotificationManager {
            val manager = context.getSystemService(NotificationManager::class.java)
            if (manager.getNotificationChannel(CHANNEL) == null) {
                // Someone who made theirs silent, or switched it off, meant it. The very first was never loud, so there only "off" counts.
                val chosen = manager.getNotificationChannel("reminders2")?.importance
                    ?: manager.getNotificationChannel("reminders")?.importance?.takeIf { it == NotificationManager.IMPORTANCE_NONE }
                manager.createNotificationChannel(NotificationChannel(CHANNEL, "Reminders", chosen ?: NotificationManager.IMPORTANCE_HIGH).apply {
                    // By name: the number behind R.raw.atlas can change with every build, and Android remembers this address.
                    setSound(
                        Uri.parse("android.resource://${context.packageName}/raw/${context.resources.getResourceEntryName(R.raw.atlas)}"),
                        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(),
                    )
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 45, 70, 45, 70, 140) // the same three beats
                })
                manager.deleteNotificationChannel("reminders2")
                manager.deleteNotificationChannel("reminders")
            }
            return manager
        }

        /** Will Android let one through? Both Atlas and its Reminders can be switched off in Android's settings. */
        fun allowed(context: Context): Boolean {
            val ours = manager(context)
            return ours.areNotificationsEnabled() && ours.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE
        }

        private fun items(context: Context): List<JSONObject> = try {
            val all = JSONObject(file(context).readText()).getJSONArray("items")
            List(all.length()) { all.getJSONObject(it) }
        } catch (_: Exception) { emptyList() }

        /** The same rule as planCovers() in src/lib/reminders.ts. */
        private fun covers(item: JSONObject, date: LocalDate): Boolean {
            val day = date.toString()
            if (item.optString("skip") == day) return false
            item.optJSONArray("dates")?.let { d -> return (0 until d.length()).any { i -> d.getString(i) == day } }
            val week: JSONArray = item.optJSONArray("weekdays") ?: return true
            return (0 until week.length()).any { week.getInt(it) == date.dayOfWeek.value % 7 }
        }

        /** Its moment on that day by the phone's own clock, or null if it isn't meant for that day. */
        private fun at(item: JSONObject, date: LocalDate, zone: ZoneId): Long? =
            if (covers(item, date)) date.atTime(LocalTime.parse(item.getString("time"))).atZone(zone).toInstant().toEpochMilli() else null

        private fun alarm(context: Context) =
            PendingIntent.getBroadcast(context, 1, Intent(context, Reminders::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

        /** The first moment after `now`. If it has passed by the time Android hears of it, the alarm goes off at once. */
        private fun schedule(context: Context, now: Long) {
            val alarms = context.getSystemService(AlarmManager::class.java)
            val zone = ZoneId.systemDefault()
            val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
            val all = items(context)
            val planned = (0L..60L).firstNotNullOfOrNull { ahead -> all.mapNotNull { at(it, today.plusDays(ahead), zone) }.filter { it > now }.minOrNull() }
            val test = prefs(context).getLong("test", 0L).takeIf { it > now }
            val next = listOfNotNull(planned, test).minOrNull()
            if (next == null) alarms.cancel(alarm(context))
            // On the minute, even while the phone sleeps. Without that permission Android may hold it back for a while.
            else if (alarms.canScheduleExactAlarms()) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, alarm(context))
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, alarm(context))
        }

        private fun show(context: Context, now: Long) {
            val kept = prefs(context)
            val zone = ZoneId.systemDefault()
            val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
            // A clock set back leaves "looked" in the future: nothing shows twice, and this look puts it right.
            // Up to 0.8.0 the last look was kept as "shown": those have been seen.
            val before = kept.getLong("looked", if (kept.contains("shown")) now else now - 30 * 60_000L)
            val since = maxOf(before, minOf(now - LATE_MS, today.atStartOfDay(zone).toInstant().toEpochMilli() - 1))
            val test = kept.getLong("test", 0L)
            val edit = kept.edit().putLong("looked", now)
            if (test <= now) edit.remove("test")
            edit.commit()
            if (!allowed(context)) return
            if (test in 1L..now) post(context, 5, "This is your test reminder. They work.", "/settings/reminders", test)
            for (item in items(context)) {
                val due = listOf(today.minusDays(1), today).mapNotNull { at(item, it, zone) }.filter { it > since && it <= now }.maxOrNull() ?: continue
                post(context, item.getString("id").hashCode(), item.getString("text"), item.getString("path"), due)
            }
        }

        private fun post(context: Context, id: Int, text: String, path: String, due: Long) {
            val open = Intent(context, MainActivity::class.java).putExtra("path", path).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            fun base() = Notification.Builder(context, CHANNEL).setSmallIcon(R.drawable.ic_mark_mono).setColor(context.getColor(R.color.icon_ground)).setCategory(Notification.CATEGORY_REMINDER)
            manager(context).notify(
                id,
                base().setContentTitle(text).setAutoCancel(true).setWhen(due).setShowWhen(true)
                    .setContentIntent(PendingIntent.getActivity(context, id, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
                    // A locked phone on a table says only that there is one.
                    .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(base().setContentTitle("Atlas reminder").build())
                    .build(),
            )
        }
    }
}
