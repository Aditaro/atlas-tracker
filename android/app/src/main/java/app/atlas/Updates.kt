package app.atlas

import android.Manifest.permission.POST_NOTIFICATIONS
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.util.Log
import android.widget.Toast
import org.json.JSONArray
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

/**
 * Updates Atlas from its own GitHub releases, only once you switch it on. It looks about once a day, on Wi-Fi,
 * while the phone lies idle. Android itself refuses a file that isn't signed with the same key as this one.
 */
class Updates : JobService() {
    @Volatile private var stopped = false

    override fun onStartJob(params: JobParameters): Boolean {
        if (!on(this)) return false
        thread {
            // Still in memory this late means something typed isn't saved yet: leave it for another night.
            val again = Server.started || try { update(applicationContext, { stopped || Server.started }) {}; false } catch (e: Exception) { Log.e("atlas", "update failed", e); true }
            jobFinished(params, again)
        }
        return true
    }

    /** Wi-Fi went, or you picked the phone up. */
    override fun onStopJob(params: JobParameters): Boolean { stopped = true; return true }

    private class Release(val name: String, val code: Long, val url: String, val size: Long, val sha256: String)

    companion object {
        private const val JOB = 1
        private val running = AtomicBoolean()

        private fun prefs(context: Context) = context.getSharedPreferences("updates", Context.MODE_PRIVATE)
        fun wanted(context: Context) = prefs(context).getBoolean("on", false)
        /** Both have to say yes: the switch in Atlas, and Android's own "allow from this source". */
        fun on(context: Context) = wanted(context) && context.packageManager.canRequestPackageInstalls()
        fun want(context: Context, yes: Boolean) { prefs(context).edit().putBoolean("on", yes).commit(); schedule(context) }

        fun schedule(context: Context) {
            val jobs = context.getSystemService(JobScheduler::class.java)
            if (!on(context)) return jobs.cancel(JOB)
            if (jobs.getPendingJob(JOB) != null) return
            jobs.schedule(
                JobInfo.Builder(JOB, ComponentName(context, Updates::class.java)).setPeriodic(24 * 3_600_000L)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED).setRequiresDeviceIdle(true).setRequiresBatteryNotLow(true).setPersisted(true).build(),
            )
        }

        private fun open(url: String) = (URL(url).openConnection() as HttpURLConnection).apply {
            setRequestProperty("User-Agent", "Atlas") // the usual one names your phone
            connectTimeout = 15_000
            readTimeout = 30_000
            check(responseCode == 200) { "status $responseCode" }
        }

        private fun newest(context: Context): Release? {
            val all = JSONArray(open(context.getString(R.string.releases)).inputStream.bufferedReader().use { it.readText() })
            val mine = context.packageManager.getPackageInfo(context.packageName, 0).longVersionCode
            return (0 until all.length()).mapNotNull { i ->
                val release = all.getJSONObject(i)
                val (a, b, c) = Regex("v(\\d+)\\.(\\d+)\\.(\\d+)").matchEntire(release.getString("tag_name"))?.destructured ?: return@mapNotNull null
                val files = release.getJSONArray("assets")
                val apk = (0 until files.length()).map(files::getJSONObject).find { it.getString("name") == "atlas.apk" } ?: return@mapNotNull null
                // The same sum as versionCode in build.gradle.kts.
                Release("$a.$b.$c", a.toLong() * 10_000 + b.toLong() * 100 + c.toLong(), apk.getString("browser_download_url"), apk.getLong("size"), apk.getString("digest").removePrefix("sha256:"))
            }.filter { it.code > mine }.maxByOrNull { it.code }
        }

        /** Find, download, check and hand to Android, which then closes Atlas and swaps it. Call off the main thread. */
        fun update(context: Context, stop: () -> Boolean, tell: (String) -> Unit) {
            if (!running.compareAndSet(false, true)) return
            try {
                val next = newest(context) ?: return tell("You have the newest version.")
                tell("Downloading ${next.name}. Atlas closes when it's ready, so open it again after a moment.")
                val installer = context.packageManager.packageInstaller
                installer.mySessions.forEach { installer.abandonSession(it.sessionId) } // a download that was cut off
                val id = installer.createSession(PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                    setAppPackageName(context.packageName)
                    setSize(next.size)
                    setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                })
                try {
                    installer.openSession(id).use { session ->
                        val sum = MessageDigest.getInstance("SHA-256")
                        session.openWrite("atlas", 0, next.size).use { out ->
                            open(next.url).inputStream.use { input ->
                                val part = ByteArray(1 shl 16)
                                while (true) {
                                    val n = input.read(part)
                                    if (n < 0) break
                                    check(!stop()) { "stopped" }
                                    sum.update(part, 0, n)
                                    out.write(part, 0, n)
                                }
                            }
                            session.fsync(out)
                        }
                        check(sum.digest().joinToString("") { "%02x".format(it) } == next.sha256) { "the download is damaged" }
                        keepPictures(context)
                        Server.flush()
                        check(!stop()) { "stopped" }
                        // Mutable, because Android writes the outcome into it; it can only ever reach our own receiver.
                        session.commit(PendingIntent.getBroadcast(context, 2, Intent(context, Updated::class.java), PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT).intentSender)
                    }
                } catch (e: Exception) { try { installer.abandonSession(id) } catch (_: Exception) { }; throw e }
            } finally { running.set(false) }
        }

        /** The shared copy has no opening pictures. If this one does, they stay. */
        private fun keepPictures(context: Context) {
            val names = context.assets.list("opening").orEmpty()
            if (names.isEmpty()) return
            val dir = File(context.filesDir, "opening").apply { mkdirs() }
            for (name in names) context.assets.open("opening/$name").use { from -> File(dir, name).outputStream().use { from.copyTo(it) } }
        }
    }
}

/** What Android says after an update is handed over. Success needs nothing: Atlas has already been replaced. */
class Updated : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_SUCCESS -> return
            // Android can always choose to ask you first.
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val ask = intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) ?: return
                if (Sleep.visible) return context.startActivity(ask)
                if (context.checkSelfPermission(POST_NOTIFICATIONS) != PERMISSION_GRANTED) return
                val manager = context.getSystemService(NotificationManager::class.java)
                manager.createNotificationChannel(NotificationChannel("updates", "Updates", NotificationManager.IMPORTANCE_LOW))
                manager.notify(3, Notification.Builder(context, "updates").setSmallIcon(R.drawable.ic_mark_mono).setColor(context.getColor(R.color.icon_ground))
                    .setContentTitle("A new Atlas is ready").setContentText("Tap to install it. Your entries stay.").setAutoCancel(true)
                    .setContentIntent(PendingIntent.getActivity(context, 3, ask, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)).build())
            }
            else -> {
                Log.e("atlas", "update refused: $status ${intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)}")
                if (Sleep.visible) Toast.makeText(context, "The update didn't install. Atlas is as it was.", Toast.LENGTH_LONG).show()
            }
        }
    }
}
