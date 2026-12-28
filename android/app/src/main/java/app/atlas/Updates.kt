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
import android.os.storage.StorageManager
import android.util.Log
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.lang.ref.WeakReference
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

/**
 * Updates Atlas from its own GitHub releases: when you tap, or by itself once you switch that on. By itself it looks
 * about once a day, on Wi-Fi, while the phone lies idle. Android refuses a file that isn't signed with the same key as this one.
 */
class Updates : JobService() {
    @Volatile private var stopped = false

    override fun onStartJob(params: JobParameters): Boolean {
        if (!on(this) || !running.compareAndSet(false, true)) return false
        thread {
            val app = applicationContext
            val again = try {
                // Still in memory this late means something typed isn't saved yet: leave it for another night. The first try
                // still looks, so Home can say there is a new one; the tries after it need not ask GitHub again.
                if (!Server.started || found(app) == null) update(app) { stopped || Server.started }
                Server.started && found(app) != null
            } catch (e: Exception) { Log.e("atlas", "update failed", e); show("idle"); true } finally { running.set(false) }
            jobFinished(params, again)
        }
        return true
    }

    /** Wi-Fi went, or you picked the phone up. */
    override fun onStopJob(params: JobParameters): Boolean { stopped = true; return true }

    private class Release(val name: String, val code: Long, val url: String, val size: Long, val sha256: String)
    /** idle, looking, downloading, waiting (for you to save), installing (Android has it) or asking (Android wants your yes). */
    private class Now(val phase: String, val note: String, val percent: Int)
    /** What went wrong, in words for the page. */
    private class Sorry(words: String) : Exception(words)

    companion object {
        private const val JOB = 1
        /** How long a tap on Update still counts after a visit to Android's settings. */
        private const val WISH_MS = 10 * 60_000L
        private val running = AtomicBoolean()
        @Volatile private var now = Now("idle", "", 0)
        @Volatile private var session = 0
        @Volatile private var hurry = false
        @Volatile private var asked: Intent? = null
        @Volatile private var window = WeakReference<MainActivity>(null)

        private fun prefs(context: Context) = context.getSharedPreferences("updates", Context.MODE_PRIVATE)
        private fun allowed(context: Context) = context.packageManager.canRequestPackageInstalls()
        private fun mine(context: Context) = context.packageManager.getPackageInfo(context.packageName, 0).longVersionCode
        private fun wanted(context: Context) = prefs(context).getBoolean("on", false)
        /** Both have to say yes: the switch in Atlas, and Android's own setting for apps that install apps. */
        fun on(context: Context) = wanted(context) && allowed(context)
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

        private fun show(phase: String, note: String = "", percent: Int = 0) {
            now = Now(phase, note, percent)
            window.get()?.let { it.runOnUiThread { it.tellUpdates() } }
        }

        /** Once handed over, Android's own record decides, so an answer that never came can't leave the button stuck. */
        private fun phase(context: Context): String {
            val phase = now.phase
            val over = (phase == "installing" || phase == "asking") && context.packageManager.packageInstaller.getSessionInfo(session) == null
            return if (over) "idle" else phase
        }

        /** The newer version the last look found, if this one hasn't caught up since: its name and size. */
        private fun found(context: Context): Pair<String, Long>? {
            val known = prefs(context)
            if (known.getLong("code", 0) <= mine(context)) return null
            return Pair(known.getString("name", null) ?: return null, known.getLong("size", 0))
        }

        /** Everything the page shows, as JSON. */
        fun describe(context: Context): JSONObject {
            val new = found(context)
            return JSONObject().put("auto", if (on(context)) "on" else if (wanted(context)) "blocked" else "off")
                .put("version", context.packageManager.getPackageInfo(context.packageName, 0).versionName)
                .put("phase", phase(context)).put("note", now.note).put("percent", now.percent)
                .put("allowed", allowed(context)).put("found", new?.first).put("size", new?.second)
        }

        /** The window shows. True if an update you asked for goes on now, because Android has just allowed it. */
        fun opened(by: MainActivity): Boolean {
            window = WeakReference(by)
            val context = by.applicationContext
            context.getSystemService(NotificationManager::class.java).cancel(UPDATED)
            schedule(context)
            val since = System.currentTimeMillis() - prefs(context).getLong("wish", 0)
            if (since !in 0L..WISH_MS || !allowed(context)) return false
            prefs(context).edit().remove("wish").commit()
            return install(context)
        }

        /** A tap on "Check for an update". It only looks. */
        fun lookNow(context: Context) {
            if (phase(context) == "idle") tapped {
                show("looking")
                show("idle", if (look(context) == null) NEWEST else "")
            }
        }

        /** A tap on "Update". False means Android has to allow it first; the wish outlives Android closing Atlas over that. */
        fun install(context: Context): Boolean {
            when (phase(context)) {
                "waiting" -> hurry = true
                "asking" -> asked?.let { context.startActivity(it) }
                "idle" -> {
                    if (!allowed(context)) { prefs(context).edit().putLong("wish", System.currentTimeMillis()).commit(); return false }
                    tapped { update(context) { false } }
                }
            }
            return true
        }

        /** One at a time, however often you tap, and it always ends with a button you can use. */
        private fun tapped(work: () -> Unit) {
            if (!running.compareAndSet(false, true)) return
            thread {
                try { work() } catch (e: Exception) { Log.e("atlas", "update failed", e); show("idle", sorry(e)) } finally { running.set(false) }
            }
        }

        private fun sorry(e: Exception) = when {
            e is Sorry -> e.message!!
            "ENOSPC" in "$e ${e.cause}" -> NO_SPACE
            e is IOException -> "Atlas couldn't reach GitHub. Check your internet and try again."
            else -> "That didn't work. Atlas is as it was. Try again later."
        }

        private fun open(url: String) = (URL(url).openConnection() as HttpURLConnection).apply {
            setRequestProperty("User-Agent", "Atlas") // the usual one names your phone
            connectTimeout = 15_000
            readTimeout = 30_000
            when (responseCode) {
                200 -> { }
                403, 429 -> throw Sorry("GitHub is turning requests away for a while. Try again in an hour.")
                else -> throw Sorry("GitHub isn't answering properly. Try again later.")
            }
        }

        /** The newest release above `mine`. Never an older one: a copy you built yourself can be ahead of GitHub. */
        private fun newest(text: String, mine: Long): Release? {
            val all = JSONArray(text)
            return (0 until all.length()).mapNotNull { i ->
                val release = all.getJSONObject(i)
                val (a, b, c) = Regex("v(\\d+)\\.(\\d+)\\.(\\d+)").matchEntire(release.getString("tag_name"))?.destructured ?: return@mapNotNull null
                val files = release.getJSONArray("assets")
                val apk = (0 until files.length()).map(files::getJSONObject).find { it.getString("name") == "atlas.apk" } ?: return@mapNotNull null
                // Without a checksum it can't be checked, so it isn't offered.
                val sum = apk.optString("digest").takeIf { it.startsWith("sha256:") } ?: return@mapNotNull null
                // The same sum as versionCode in build.gradle.kts.
                Release("$a.$b.$c", a.toLong() * 10_000 + b.toLong() * 100 + c.toLong(), apk.getString("browser_download_url"), apk.getLong("size"), sum.removePrefix("sha256:"))
            }.filter { it.code > mine }.maxByOrNull { it.code }
        }

        private fun look(context: Context): Release? {
            val next = newest(open(context.getString(R.string.releases)).inputStream.bufferedReader().use { it.readText() }, mine(context))
            prefs(context).edit().putLong("code", next?.code ?: 0).putString("name", next?.name).putLong("size", next?.size ?: 0).commit()
            return next
        }

        /** Find, download, check and hand to Android, which then closes Atlas and swaps it. Call off the main thread, holding `running`. */
        private fun update(context: Context, stop: () -> Boolean) {
            show("looking")
            val next = look(context) ?: return show("idle", NEWEST)
            check(!stop()) { "stopped" }
            val installer = context.packageManager.packageInstaller
            context.getSystemService(NotificationManager::class.java).cancel(ASK) // it is about an older download
            session = 0 // so the end of an older one isn't taken for the end of this one
            installer.mySessions.forEach { installer.abandonSession(it.sessionId) } // a download that was cut off
            // The download, then the program files Atlas unpacks from it.
            if (context.getSystemService(StorageManager::class.java).getAllocatableBytes(StorageManager.UUID_DEFAULT) < next.size * 2) throw Sorry(NO_SPACE)
            show("downloading")
            val id = installer.createSession(PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                setAppPackageName(context.packageName)
                setSize(next.size)
                setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
            })
            try {
                installer.openSession(id).use { target ->
                    val sum = MessageDigest.getInstance("SHA-256")
                    target.openWrite("atlas", 0, next.size).use { out ->
                        open(next.url).inputStream.use { input ->
                            val part = ByteArray(1 shl 16)
                            var done = 0L
                            while (true) {
                                val n = input.read(part)
                                if (n < 0) break
                                check(!stop()) { "stopped" }
                                done += n
                                if (done > next.size) throw Sorry(DAMAGED)
                                sum.update(part, 0, n)
                                out.write(part, 0, n)
                                val percent = (done * 100 / next.size).toInt()
                                if (percent != now.percent) show("downloading", percent = percent)
                            }
                        }
                        target.fsync(out)
                    }
                    if (sum.digest().joinToString("") { "%02x".format(it) } != next.sha256) throw Sorry(DAMAGED)
                    keepPictures(context)
                    Server.flush() // can take a minute, so it comes before the last look at what you're doing
                    // Atlas closes next, so what you're typing or recording comes first, unless you say otherwise.
                    hurry = false
                    while (!hurry && !stop() && window.get()?.writing() == true) {
                        if (now.phase != "waiting") show("waiting")
                        Thread.sleep(1_000)
                    }
                    session = id
                    show("installing")
                    check(!stop()) { "stopped" }
                    // Android needs a few seconds more, and you may be on any page.
                    if (window.get() != null) context.mainExecutor.execute { Toast.makeText(context, "Atlas closes in a moment to update", Toast.LENGTH_LONG).show() }
                    // Mutable, because Android writes the outcome into it; it can only ever reach our own receiver.
                    target.commit(PendingIntent.getBroadcast(context, 2, Intent(context, Updated::class.java), PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT).intentSender)
                }
            } catch (e: Exception) { try { installer.abandonSession(id) } catch (_: Exception) { }; throw e }
        }

        /** Android wants your yes. The box can be opened again from the button if it gets lost. */
        fun asking(id: Int, ask: Intent) { session = id; asked = ask; show("asking") }

        /** Android didn't install it. False if that is about a download already given up on. */
        fun refused(id: Int, status: Int): Boolean {
            if (id != session) return false
            session = 0
            show("idle", when (status) {
                PackageInstaller.STATUS_FAILURE_ABORTED -> "The update was cancelled. Atlas is as it was."
                PackageInstaller.STATUS_FAILURE_STORAGE -> NO_SPACE
                else -> "Android didn't accept the update. Atlas is as it was."
            })
            return true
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

private const val ASK = 3
private const val UPDATED = 4
private const val NEWEST = "You have the newest version."
private const val DAMAGED = "The download was damaged, so nothing was installed. Try again."
private const val NO_SPACE = "There isn't enough free space on your phone. Make some room and try again."

/**
 * What Android says after an update is handed over, and once it is in. This process ends when Atlas is replaced, so
 * "replaced" always reaches the new version, whichever version did the updating.
 */
class Updated : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) return updated(context)
        val id = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1)
        when (val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_SUCCESS -> return
            // Android can always choose to ask you first.
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val ask = intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) ?: return
                Updates.asking(id, ask)
                if (Sleep.visible) return context.startActivity(ask)
                tell(context, ASK, "A new Atlas is ready", "Tap to install it. Your entries stay.", ask)
            }
            else -> {
                Log.e("atlas", "update refused: $status ${intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)}")
                if (Updates.refused(id, status) && Sleep.visible) Toast.makeText(context, "The update didn't install. Atlas is as it was.", Toast.LENGTH_LONG).show()
            }
        }
    }

    /** Only after Atlas updated itself: installing by hand already ends on a screen that says so. */
    private fun updated(context: Context) {
        context.getSystemService(NotificationManager::class.java).cancel(ASK)
        if (Sleep.visible || context.packageManager.getInstallSourceInfo(context.packageName).installingPackageName != context.packageName) return
        tell(context, UPDATED, "Atlas is updated", "Tap to open it.", Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    private fun tell(context: Context, id: Int, title: String, text: String, open: Intent) {
        if (context.checkSelfPermission(POST_NOTIFICATIONS) != PERMISSION_GRANTED) return
        val manager = context.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("updates", "Updates", NotificationManager.IMPORTANCE_LOW))
        manager.notify(id, Notification.Builder(context, "updates").setSmallIcon(R.drawable.ic_mark_mono).setColor(context.getColor(R.color.icon_ground))
            .setContentTitle(title).setContentText(text).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(context, id, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)).build())
    }
}
