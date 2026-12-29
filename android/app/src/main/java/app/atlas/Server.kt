package app.atlas

import android.content.Context
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.util.TimeZone
import java.util.zip.ZipInputStream
import kotlin.concurrent.thread

/** Starts Node once per process and reports when Atlas is ready. */
object Server {
    const val PORT = 43117 // Fixed: a page's saved drafts belong to its address.
    const val ORIGIN = "http://127.0.0.1:$PORT"

    enum class State { STARTING, READY, FAILED }
    @Volatile var state = State.STARTING; private set
    @Volatile var started = false; private set
    /** A new secret every launch. Only this app's window knows it. */
    val key: String = ByteArray(32).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }

    private external fun run(args: Array<String>, env: Array<String>): Int

    /** Only ever called by the window: a reminder waking the app must not start all of this. */
    @Synchronized fun start(app: Context) {
        if (started) return
        started = true
        thread(name = "atlas-node") { launch(app) }
    }

    /** Force everything saved so far onto storage, so even a dead battery can't undo it. */
    fun flush() {
        if (state != State.READY) return
        try {
            val c = URL("$ORIGIN/__flush").openConnection() as HttpURLConnection
            c.requestMethod = "POST"
            c.setRequestProperty("Cookie", "atlas_key=$key")
            c.connectTimeout = 2_000
            c.readTimeout = 60_000 // the first one each day also writes a backup
            check(c.responseCode == 204) { "flush ${c.responseCode}" }
        } catch (e: Exception) {
            android.util.Log.e("atlas", "flush failed", e)
        }
    }

    private fun launch(app: Context) {
        try {
            val code = unpack(app)
            val data = File(app.filesDir, "data")
            val ready = File(data, "ready").apply { delete() }
            thread(name = "atlas-ready") {
                while (state == State.STARTING) {
                    if (ready.exists()) state = State.READY else Thread.sleep(25)
                }
            }
            System.loadLibrary("atlas")
            run(
                arrayOf("node", File(code, "main.mjs").path, data.path),
                arrayOf(
                    "ATLAS_ANDROID", "${android.os.Build.VERSION.RELEASE}, ${android.os.Build.MODEL}",
                    "ATLAS_KEY", key, "ATLAS_PORT", "$PORT", "TZ", TimeZone.getDefault().id,
                    // Compiled code is kept beside the program files, so an update starts a fresh one.
                    "NODE_COMPILE_CACHE", File(code, "compiled").path,
                    "HOME", app.filesDir.path, "TMPDIR", app.cacheDir.path,
                ),
            )
        } catch (e: Throwable) {
            android.util.Log.e("atlas", "server failed", e)
        }
        state = State.FAILED // Node only returns if it stopped.
    }

    /** Copy the program files out of the app once per installed version. */
    private fun unpack(app: Context): File {
        val stamp = app.packageManager.getPackageInfo(app.packageName, 0).lastUpdateTime
        val dir = File(app.noBackupFilesDir, "code-$stamp")
        if (dir.exists()) return dir
        app.noBackupFilesDir.listFiles { f -> f.name.startsWith("code-") }?.forEach { it.deleteRecursively() }
        val temp = File(app.noBackupFilesDir, "code-partial").apply { deleteRecursively() }
        ZipInputStream(app.assets.open("atlas.zip").buffered(1 shl 16)).use { zip ->
            generateSequence { zip.nextEntry }.forEach { entry ->
                val file = File(temp, entry.name)
                check(file.canonicalPath.startsWith(temp.canonicalPath)) { "Bad path in atlas.zip" }
                if (entry.isDirectory) file.mkdirs() else {
                    file.parentFile!!.mkdirs()
                    file.outputStream().use { zip.copyTo(it, 1 shl 16) }
                }
            }
        }
        check(temp.renameTo(dir)) { "Could not install program files" }
        return dir
    }
}
