package app.atlas

import android.Manifest.permission.POST_NOTIFICATIONS
import android.Manifest.permission.RECORD_AUDIO
import android.annotation.SuppressLint
import android.app.Activity
import android.app.UiModeManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.provider.Settings
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import androidx.core.content.FileProvider
import androidx.webkit.WebStorageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

class MainActivity : Activity() {
    private lateinit var root: FrameLayout
    private var web: WebView? = null
    private var opening: Opening? = null
    private var picking: ValueCallback<Array<Uri>>? = null
    private var wantsMic: PermissionRequest? = null
    private var shot: Uri? = null
    private var saving: String? = null
    /** Back closes an open box or sheet, then goes back a page, then goes Home, then leaves Atlas. */
    private val back = OnBackInvokedCallback {
        val page = web
        if (page == null) moveTaskToBack(true)
        else page.evaluateJavascript("(()=>{const d=[...document.querySelectorAll('dialog[open]')].pop();d?.close();return !!d})()") {
            val path = page.url?.let { url -> Uri.parse(url).path }
            when {
                it == "true" -> { }
                page.canGoBack() -> page.goBack()
                // Home, or on the way there. Without a name yet, Home only leads back to the welcome page.
                path == null || path in setOf("/", "/__start", "/welcome") -> moveTaskToBack(true)
                // Home takes this page's place, so the next back leaves instead of coming round again.
                else -> page.evaluateJavascript("location.replace('${Server.ORIGIN}/__start')", null)
            }
        }
    }

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, back)
        val first = !File(filesDir, "data/db").exists()
        Server.start(applicationContext) // before the opening is drawn, so it gets going at once
        saving = saved?.getString("saving")
        File(cacheDir, "camera").deleteRecursively() // the last shot is saved by now, or was abandoned
        setRecentsScreenshotEnabled(false) // Money and journals don't belong in the app switcher.
        // The same ground as the page, so the strip behind the clock never looks like a separate bar.
        val window = FrameLayout(this).apply { setBackgroundColor(Look(this@MainActivity).ground) }
        root = FrameLayout(this)
        window.addView(root, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        opening = Opening(this, first).also { window.addView(it, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT)) } // over the page until it shows
        // Keep the page clear of the camera, gesture bar and keyboard.
        root.setOnApplyWindowInsetsListener { v, insets ->
            val i = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
            v.setPadding(i.left, i.top, i.right, i.bottom)
            WindowInsets.CONSUMED
        }
        setContentView(window)
        waitForServer()
        root.postDelayed({ CookieManager.getInstance() }, 300) // loads Android's web view while the server starts, not after
    }

    private fun waitForServer() {
        when (Server.state) {
            Server.State.STARTING -> root.postDelayed(::waitForServer, 40)
            Server.State.READY -> open()
            Server.State.FAILED -> opening?.fail("Atlas couldn't start. Your data has not been changed.\nClose the app completely and open it again.")
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun open() {
        if (isDestroyed) return
        WebView.setWebContentsDebuggingEnabled(applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        val view = WebView(this)
        view.setBackgroundColor(Color.TRANSPARENT) // so the ground shows until the page does
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setSupportMultipleWindows(false)
        }
        view.webViewClient = object : WebViewClient() {
            /** This window only ever shows Atlas; anything else opens in the browser. */
            override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.toString() == "atlas://restart") { restart(); return true }
                if (url.toString() == "atlas://reset") { reset(); return true }
                if (url.toString() == "atlas://notifications") { askNotifications(); return true }
                if (url.toString().startsWith("atlas://reminders/")) { reminders(url.lastPathSegment); return true }
                if (url.toString().startsWith("atlas://copies/")) { copies(url.lastPathSegment); return true }
                if (url.toString() == "atlas://feedback") { feedback(); return true }
                if (url.toString().startsWith("atlas://updates/")) { updates(url.lastPathSegment); return true }
                if (url.toString().startsWith("${Server.ORIGIN}/")) return false
                if (url.scheme == "https" || url.scheme == "http") {
                    try { startActivity(Intent(Intent.ACTION_VIEW, url)) } catch (_: ActivityNotFoundException) { }
                }
                return true
            }

            override fun onPageCommitVisible(v: WebView, url: String) { opening?.leave(); opening = null; tellNotifications(); tellUpdates(); tellCopies(); syncReminders() }

            override fun onPageFinished(v: WebView, url: String) = matchTheme(v)
            override fun doUpdateVisitedHistory(v: WebView, url: String, isReload: Boolean) {
                matchTheme(v)
                v.postDelayed({ matchTheme(v) }, 1_200) // a new story reaches the page a moment after the address
            }

            /** Android may stop the page to save memory. Rebuild it rather than crash; drafts are kept by the page. */
            override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                root.removeView(v); v.destroy(); web = null; open()
                return true
            }
        }
        // Any download (a backup, an export) goes where you choose, with Android's own save screen.
        view.setDownloadListener { url, _, disposition, mime, _ ->
            if (!url.startsWith("${Server.ORIGIN}/")) return@setDownloadListener
            saving = url
            val name = URLUtil.guessFileName(url, disposition, mime)
            startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name), SAVE)
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, result: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                picking?.onReceiveValue(null)
                picking = result
                val wantsCamera = params.isCaptureEnabled && params.acceptTypes.any { it.startsWith("image/") }
                val media = params.acceptTypes.any { it.startsWith("image/") || it.startsWith("audio/") || it.startsWith("video/") }
                // Phones label a .csv as almost anything, and grey out what doesn't match. So every file can be chosen, and the page checks it.
                val anyFile = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                try { startActivityForResult(if (wantsCamera) cameraIntent() else if (media) params.createIntent() else anyFile, PICK) } catch (_: ActivityNotFoundException) { picking = null; return false }
                return true
            }

            override fun onPermissionRequest(request: PermissionRequest) {
                val mic = request.origin.toString().trimEnd('/') == Server.ORIGIN && PermissionRequest.RESOURCE_AUDIO_CAPTURE in request.resources
                if (!mic) return request.deny()
                if (checkSelfPermission(RECORD_AUDIO) == PERMISSION_GRANTED) return request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                wantsMic = request
                requestPermissions(arrayOf(RECORD_AUDIO), MIC)
            }
        }
        WebViewCompat.addDocumentStartJavaScript(view, BUSY_JS, setOf(Server.ORIGIN))
        CookieManager.getInstance().setCookie(Server.ORIGIN, "atlas_key=${Server.key}; Path=/; HttpOnly; SameSite=Strict") {
            view.loadUrl("${Server.ORIGIN}/__start")
            intent?.let(::follow)
        }
        web = view
        root.addView(view, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    }

    /** What Android draws itself follows the page: light or dark, which Android remembers for the next start, and your story's colours, which Look does. */
    private fun matchTheme(page: WebView) {
        page.evaluateJavascript(MATCH_JS) {
            val now = it.trim('"').split('|')
            val mode = when (now[0]) {
                "dark" -> UiModeManager.MODE_NIGHT_YES
                "light" -> UiModeManager.MODE_NIGHT_NO
                "system" -> UiModeManager.MODE_NIGHT_AUTO
                else -> return@evaluateJavascript
            }
            getSystemService(UiModeManager::class.java).setApplicationNightMode(mode)
            // Halfway through a change, the page and Android differ for a moment. onConfigurationChanged asks again.
            if (page !== web || now[1] != resources.configuration.isNightModeActive.toString()) return@evaluateJavascript
            val look = Look(this).apply { keep(now[2], now.drop(3)) }
            (root.parent as View).setBackgroundColor(look.ground)
        }
    }

    /** Light or dark changed while Atlas is open. The page changes by itself; the strips above and below it don't. */
    override fun onConfigurationChanged(now: Configuration) {
        super.onConfigurationChanged(now)
        (root.parent as View).setBackgroundColor(Look(this).ground)
        web?.let { view -> view.postDelayed({ matchTheme(view) }, 300) } // and learn the story's colours for this mode
        val icons = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
        window.insetsController?.setSystemBarsAppearance(if (now.isNightModeActive) 0 else icons, icons)
    }

    /** Android may close Atlas while its save screen is open; this is how the new window knows what it was saving. */
    override fun onSaveInstanceState(out: Bundle) {
        super.onSaveInstanceState(out)
        out.putString("saving", saving)
    }

    private fun save(from: String?, to: Uri) {
        thread {
            val ok = try {
                checkNotNull(from) { "nothing to save" }
                for (i in 0 until 400) if (Server.state == Server.State.STARTING) Thread.sleep(50) else break
                val cookies = "atlas_key=${Server.key}; ${CookieManager.getInstance().getCookie(Server.ORIGIN).orEmpty().split("; ").filterNot { it.startsWith("atlas_key=") }.joinToString("; ")}"
                val c = URL(from).openConnection() as HttpURLConnection
                c.setRequestProperty("Cookie", cookies)
                check(c.responseCode == 200) { "status ${c.responseCode}" }
                c.inputStream.use { input -> contentResolver.openOutputStream(to, "wt")!!.use { input.copyTo(it) } }
                true
            } catch (e: Exception) {
                android.util.Log.e("atlas", "save failed", e)
                // Half a backup is worse than none: it looks like one.
                try { DocumentsContract.deleteDocument(contentResolver, to) } catch (_: Exception) { }
                false
            }
            runOnUiThread { Toast.makeText(this, if (ok) "Saved" else "That didn't save. Try again.", Toast.LENGTH_LONG).show() }
        }
    }

    /** Tapping a reminder opens the page it is about. Only ever a page of Atlas itself. */
    private fun follow(from: Intent) {
        val path = from.getStringExtra("path") ?: return
        from.removeExtra("path")
        if (Regex("/[a-z0-9/-]*").matches(path)) web?.let { view -> view.postDelayed({ if (web === view) view.loadUrl(Server.ORIGIN + path) }, if (view.url == null) 700 else 0) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (web != null) follow(intent)
    }

    private val mayNotify get() = checkSelfPermission(POST_NOTIFICATIONS) == PERMISSION_GRANTED

    private val askedBefore get() = getSharedPreferences("asked", MODE_PRIVATE).getBoolean("notifications", false)

    /** Android asks at most twice; after that, or once switched off, the only way is its settings screen. */
    private val notifyBlocked get() = if (mayNotify) !Reminders.allowed(this) else askedBefore && !shouldShowRequestPermissionRationale(POST_NOTIFICATIONS)

    /** Let the page show whether Android will let reminders through. */
    private fun tellNotifications() {
        val state = if (Reminders.allowed(this)) "granted" else if (notifyBlocked) "denied" else "default"
        web?.evaluateJavascript("window.__atlasNotify='$state';dispatchEvent(new Event('atlas-notify'))", null)
    }

    private fun askNotifications() {
        if (Reminders.allowed(this)) return tellNotifications()
        if (notifyBlocked) {
            // With the permission given, it is only the Reminders switch that is off.
            startActivity(Intent(if (mayNotify) Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS else Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, packageName).putExtra(Settings.EXTRA_CHANNEL_ID, Reminders.CHANNEL))
        } else {
            getSharedPreferences("asked", MODE_PRIVATE).edit().putBoolean("notifications", true).apply()
            requestPermissions(arrayOf(POST_NOTIFICATIONS), NOTIFY)
        }
    }

    /** Let the page show how updating stands. It goes in as JSON, so nothing in it can run. */
    fun tellUpdates() {
        val now = Updates.describe(this)
        root.keepScreenOn = now.getString("phase") in setOf("looking", "downloading", "installing") // a sleeping phone cuts the download off
        web?.evaluateJavascript("window.__atlasUpdate=$now;dispatchEvent(new Event('atlas-updates'))", null)
    }

    /** Whether the page holds something typed or recorded that isn't saved. Call off the main thread. */
    fun writing(): Boolean {
        val answer = LinkedBlockingQueue<String>()
        runOnUiThread { web?.evaluateJavascript("window.__atlasBusy && window.__atlasBusy()") { answer.offer(it) } }
        return answer.poll(3, TimeUnit.SECONDS) == "true"
    }

    /** Hand the phone the newest reminders. With the first one, ask to show them, once. */
    private fun syncReminders() {
        thread {
            Reminders.sync(applicationContext)
            if (Reminders.any(applicationContext)) runOnUiThread { if (Sleep.visible && !isDestroyed && !mayNotify && !askedBefore) askNotifications() }
        }
    }

    private fun reminders(what: String?) {
        when (what) {
            "sync" -> syncReminders()
            "test" -> Reminders.test(this)
            "settings" -> startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        }
    }

    private fun updates(what: String?) {
        when (what) {
            "on" -> { Updates.want(this, true); if (!Updates.on(this)) allowInstalls() }
            "off" -> Updates.want(this, false)
            "check" -> Updates.lookNow(applicationContext)
            "install" -> if (!Updates.install(applicationContext)) allowInstalls()
        }
        tellUpdates()
    }

    /** Let the page show how the daily copy stands. */
    fun tellCopies() { web?.evaluateJavascript("window.__atlasCopies=${Copies.describe(this)};dispatchEvent(new Event('atlas-copies'))", null) }

    private fun copies(what: String?) {
        when (what) {
            "choose" -> startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, "Atlas backup.atlas"), COPY)
            "now" -> thread { Copies.copy(applicationContext) }
            "stop" -> { Copies.stop(this); tellCopies() }
        }
    }

    private fun allowInstalls() = startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))

    /** A restored database is swapped in when Atlas starts, so start it again. */
    private fun restart() {
        startActivity(Intent.makeRestartActivityTask(ComponentName(this, MainActivity::class.java)))
        Runtime.getRuntime().exit(0)
    }

    /** After "Reset Atlas": forget what the window itself kept (drafts, choices) and the old reminders too. */
    private fun reset() {
        Reminders.clear(this)
        Copies.stop(this) // or tomorrow's empty backup would write over the copy you kept
        File(cacheDir, "camera").deleteRecursively()
        val storage = WebStorage.getInstance()
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DELETE_BROWSING_DATA)) WebStorageCompat.deleteBrowsingData(storage, ::restart)
        else { storage.deleteAllData(); root.postDelayed(::restart, 500) }
    }

    /** Opens the share sheet with version details and nothing personal. You choose who gets it. */
    private fun feedback() {
        val version = packageManager.getPackageInfo(packageName, 0).versionName
        val text = "Atlas feedback\n\nWhat happened, or what would you change?\n\n\n(Atlas $version, Android ${android.os.Build.VERSION.RELEASE}, ${android.os.Build.MODEL})"
        startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "Send feedback"))
    }

    /** The phone's own camera app takes the picture into our private folder, so Atlas needs no camera permission. */
    private fun cameraIntent(): Intent {
        val dir = File(cacheDir, "camera").apply { deleteRecursively(); mkdirs() } // earlier shots are already saved or abandoned
        val uri = FileProvider.getUriForFile(this, "$packageName.camera", File(dir, "photo.jpg"))
        shot = uri
        return Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }

    @Deprecated("The platform Activity has no replacement without another library")
    override fun onActivityResult(request: Int, result: Int, intent: Intent?) {
        super.onActivityResult(request, result, intent)
        if (request == SAVE) {
            val from = saving
            val to = intent?.data
            saving = null
            if (result == RESULT_OK && to != null) save(from, to)
            return
        }
        if (request == COPY) {
            if (result == RESULT_OK) intent?.data?.let { if (!Copies.choose(applicationContext, it)) Toast.makeText(this, "That place can't keep a daily copy. Pick another.", Toast.LENGTH_LONG).show() }
            return tellCopies()
        }
        if (request != PICK) return
        val taken = shot
        shot = null
        val files = if (taken == null) WebChromeClient.FileChooserParams.parseResult(result, intent)
            else if (result == RESULT_OK) arrayOf(taken) else null
        // This runs before onResume, while the page still counts as hidden and may not draw. Hand the photo over once it is back.
        root.post { picking?.onReceiveValue(files); picking = null; web?.invalidate() }
    }

    override fun onRequestPermissionsResult(request: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(request, permissions, results)
        if (request == NOTIFY) return tellNotifications()
        if (request != MIC) return
        wantsMic?.run { if (results.firstOrNull() == PERMISSION_GRANTED) grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else deny() }
        wantsMic = null
    }

    override fun onStart() {
        super.onStart()
        Sleep.visible = true
        Sleep.cancel(this)
        tellNotifications() // may have changed in Android's settings
        if (Updates.opened(this)) {
            // Android may have closed Atlas over its setting. Then go back to where the progress shows.
            if (web?.url == null) intent?.putExtra("path", "/settings")
            Toast.makeText(this, "Allowed. Atlas goes on with the update.", Toast.LENGTH_LONG).show()
        }
        thread { Reminders.look(applicationContext) } // some phones drop an app's alarms when they stop it
        Copies.opened(this)
        tellUpdates()
    }

    override fun onStop() {
        super.onStop()
        Sleep.visible = false
        thread { Reminders.sync(applicationContext); Server.flush() }
        // Choosing a file or answering a permission question also hides this window.
        if (picking != null || wantsMic != null || saving != null) return
        val view = web ?: return Sleep.later(this)
        view.evaluateJavascript("window.__atlasBusy && window.__atlasBusy()") { if (it != "true" && !Sleep.visible) Sleep.later(this) }
    }

    override fun onDestroy() {
        web?.destroy()
        super.onDestroy()
    }

    private companion object {
        const val PICK = 1
        const val MIC = 2
        const val SAVE = 3
        const val COPY = 5
        const val NOTIFY = 4

        /** The theme chosen, whether it is dark now, the story worn, and its ground, ink and accent. */
        const val MATCH_JS = """
            document.readyState === "loading" ? null : (() => {
              const h = document.documentElement, all = getComputedStyle(h), body = getComputedStyle(document.body);
              return [h.dataset.theme || "system", all.colorScheme === "dark", h.dataset.tale || "", body.backgroundColor, body.color, all.accentColor].join("|");
            })()"""

        /** Busy = words still standing in a field on this page, or a recording that isn't saved. Then Atlas must not quit. */
        const val BUSY_JS = """
            (() => {
              const typed = new Map(); // each field, and the page it was on
              // A tick, a choice or a reminder's time saves by itself, or takes no effort to give again.
              addEventListener("input", (e) => { if (!e.target.matches("select, [type=checkbox], [type=radio], [type=range], [type=time]")) typed.set(e.target, location.href); }, true);
              addEventListener("submit", () => typed.clear(), true);
              // Saving empties the field or takes it away.
              const written = ([field, page]) => page === location.href && field.isConnected && (field.value ?? field.textContent).trim();
              window.__atlasBusy = () => [...typed].some(written) || document.documentElement.dataset.unsaved === "1";
            })();"""
    }
}
