package app.atlas

import android.Manifest.permission.POST_NOTIFICATIONS
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.webkit.CookieManager
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId

/**
 * Reminders with Atlas fully closed. The plan is a small file; Android's alarm service holds only the
 * next moment, wakes this for an instant to show it, and is told the one after. Node never starts.
 */
class Reminders : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        // An alarm, a restart, an update, or the clock or time zone changing: all mean "look again".
        show(context)
        schedule(context)
        Updates.schedule(context)
    }

    companion object {
        private const val CHANNEL = "reminders"
        /** A phone that was off can still show what it missed, but not a whole day's worth. */
        private const val LATE_HOURS = 4L

        private fun file(context: Context) = File(context.filesDir, "reminders.json")
        private fun prefs(context: Context) = context.getSharedPreferences("reminders", Context.MODE_PRIVATE)

        /** Bring the plan up to date from the running server. Call off the main thread. */
        fun sync(context: Context) {
            if (Server.state != Server.State.READY) return
            try {
                val c = URL("${Server.ORIGIN}/api/reminders/plan").openConnection() as HttpURLConnection
                c.setRequestProperty("Cookie", CookieManager.getInstance().getCookie(Server.ORIGIN) ?: return)
                c.connectTimeout = 2_000
                c.readTimeout = 10_000
                check(c.responseCode == 200) { "plan ${c.responseCode}" }
                val text = c.inputStream.bufferedReader().use { it.readText() }
                JSONObject(text).getJSONArray("items") // never replace a good plan with something unreadable
                val temp = File(context.filesDir, "reminders.partial")
                temp.writeText(text)
                check(temp.renameTo(file(context)))
            } catch (e: Exception) {
                android.util.Log.e("atlas", "reminder plan failed", e)
            }
            schedule(context)
        }

        fun clear(context: Context) {
            file(context).delete()
            prefs(context).edit().clear().commit()
            context.getSystemService(NotificationManager::class.java).cancelAll()
            schedule(context)
        }

        private fun items(context: Context): List<JSONObject> = try {
            val all = JSONObject(file(context).readText()).getJSONArray("items")
            List(all.length()) { all.getJSONObject(it) }
        } catch (_: Exception) { emptyList() }

        /** The same rule as planCovers() in src/lib/queries/reminders.ts. */
        private fun covers(item: JSONObject, date: LocalDate): Boolean {
            val day = date.toString()
            if (item.optString("skip") == day) return false
            item.optJSONArray("dates")?.let { d -> return (0 until d.length()).any { i -> d.getString(i) == day } }
            val week: JSONArray = item.optJSONArray("weekdays") ?: return true
            return (0 until week.length()).any { week.getInt(it) == date.dayOfWeek.value % 7 }
        }

        private fun at(item: JSONObject, date: LocalDate): LocalDateTime? =
            if (covers(item, date)) date.atTime(LocalTime.parse(item.getString("time"))) else null

        private fun alarm(context: Context) =
            PendingIntent.getBroadcast(context, 1, Intent(context, Reminders::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

        private fun schedule(context: Context) {
            val alarms = context.getSystemService(AlarmManager::class.java)
            val now = LocalDateTime.now()
            val all = items(context)
            val next = (0L..60L).firstNotNullOfOrNull { ahead ->
                all.mapNotNull { at(it, now.toLocalDate().plusDays(ahead)) }.filter { it > now }.minOrNull()
            }
            if (next == null) alarms.cancel(alarm(context))
            // May come a few minutes late to save battery; needs no special permission.
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(), alarm(context))
        }

        private fun show(context: Context) {
            val now = LocalDateTime.now()
            val before = try { LocalDateTime.parse(prefs(context).getString("shown", null)) } catch (_: Exception) { now.minusMinutes(30) }
            val since = maxOf(before, now.minusHours(LATE_HOURS))
            prefs(context).edit().putString("shown", now.toString()).apply()
            // While you're looking at Atlas it shows these itself.
            if (Sleep.visible || context.checkSelfPermission(POST_NOTIFICATIONS) != PERMISSION_GRANTED) return
            val manager = context.getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_DEFAULT))
            for (item in items(context)) {
                val due = listOf(now.toLocalDate().minusDays(1), now.toLocalDate()).mapNotNull { at(item, it) }.any { it > since && it <= now }
                if (!due) continue
                val id = item.getString("id").hashCode()
                val open = Intent(context, MainActivity::class.java).putExtra("path", item.getString("path")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                fun base() = Notification.Builder(context, CHANNEL).setSmallIcon(R.drawable.ic_mark_mono).setColor(context.getColor(R.color.icon_ground))
                manager.notify(
                    id,
                    base().setContentTitle(item.getString("text")).setAutoCancel(true)
                        .setContentIntent(PendingIntent.getActivity(context, id, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
                        // A locked phone on a table says only that there is one.
                        .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(base().setContentTitle("Atlas reminder").build())
                        .build(),
                )
            }
        }
    }
}
