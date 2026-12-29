package app.atlas

import android.app.job.JobParameters
import android.app.job.JobService
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import org.json.JSONObject
import java.io.File
import java.lang.ref.WeakReference
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

/**
 * A second copy of the newest daily backup, in one file you picked: in Google Drive, or anywhere else Android can save.
 * Once a day, on Wi-Fi, with Atlas closed or open. Android hands Atlas that one file and nothing else, so it needs no
 * Google sign-in. Drive keeps what the file held before for about a month.
 */
class Copies : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        thread { jobFinished(params, !copy(applicationContext)) }
        return true
    }

    override fun onStopJob(params: JobParameters) = true

    companion object {
        private const val BOTH = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
        private val running = AtomicBoolean()
        val busy get() = running.get()
        @Volatile private var window = WeakReference<MainActivity>(null)

        private fun prefs(context: Context) = context.getSharedPreferences("copies", Context.MODE_PRIVATE)
        private fun target(context: Context) = prefs(context).getString("to", null)?.let(Uri::parse)

        fun opened(by: MainActivity) { window = WeakReference(by); schedule(by.applicationContext) }

        private fun schedule(context: Context) = Daily.set(context, Daily.COPIES, Copies::class.java, target(context) != null)

        /** Keep the file just made, for good. False if the place it is in only lends it for a moment. */
        fun choose(context: Context, to: Uri): Boolean {
            try { context.contentResolver.takePersistableUriPermission(to, BOTH) } catch (e: SecurityException) { Log.e("atlas", "no lasting copy there", e); return false }
            stop(context)
            prefs(context).edit().putString("to", to.toString()).commit()
            schedule(context)
            thread { copy(context) }
            return true
        }

        /** Leaves the file where it is, and never writes to it again. */
        fun stop(context: Context) {
            target(context)?.let { try { context.contentResolver.releasePersistableUriPermission(it, BOTH) } catch (_: SecurityException) { } }
            prefs(context).edit().clear().commit()
            schedule(context)
        }

        /** True unless it is worth another try. */
        fun copy(context: Context): Boolean {
            val to = target(context) ?: return true
            val from = File(context.filesDir, "data/backups").listFiles { f -> f.name.endsWith(".atlas") }?.maxByOrNull { it.name } ?: return true
            if (from.name == prefs(context).getString("copied", null) || !running.compareAndSet(false, true)) return true
            tell()
            return try {
                context.contentResolver.openOutputStream(to, "wt")!!.use { out -> from.inputStream().use { it.copyTo(out) } }
                if (target(context) == to) prefs(context).edit().putString("copied", from.name).putLong("at", System.currentTimeMillis()).remove("failed").commit()
                true
            } catch (e: Exception) {
                Log.e("atlas", "copy failed", e)
                if (target(context) == to) prefs(context).edit().putBoolean("failed", true).remove("copied").commit()
                false
            } finally { running.set(false); tell() }
        }

        private fun tell() { window.get()?.let { it.runOnUiThread { it.tellCopies() } } }

        /** Everything the page shows, as JSON. */
        fun describe(context: Context): JSONObject {
            val to = target(context) ?: return JSONObject().put("on", false)
            return JSONObject().put("on", true).put("drive", to.authority.orEmpty().startsWith("com.google.android.apps.docs"))
                .put("at", prefs(context).getLong("at", 0)).put("failed", prefs(context).getBoolean("failed", false)).put("busy", busy)
        }
    }
}
