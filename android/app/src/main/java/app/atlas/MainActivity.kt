package app.atlas

import android.Manifest.permission.POST_NOTIFICATIONS
import android.Manifest.permission.RECORD_AUDIO
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.content.res.Configuration
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.provider.Settings
import android.view.Gravity
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.WindowInsets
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
import android.widget.ImageView
import android.widget.TextView
import android.widget.Toast
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import androidx.core.content.FileProvider
import androidx.webkit.WebStorageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class MainActivity : Activity() {
    private lateinit var root: FrameLayout
    private lateinit var status: TextView
    private var web: WebView? = null
    private var picture: ImageView? = null
    private var picking: ValueCallback<Array<Uri>>? = null
    private var wantsMic: PermissionRequest? = null
    private var shot: Uri? = null
    private var saving: String? = null
    /** Back closes an open box or sheet, then goes back a page, then leaves Atlas. */
    private val back = OnBackInvokedCallback {
        val page = web
        if (page == null) moveTaskToBack(true)
        else page.evaluateJavascript("(()=>{const d=[...document.querySelectorAll('dialog[open]')].pop();d?.close();return !!d})()") {
            if (it != "true") { if (page.canGoBack()) page.goBack() else moveTaskToBack(true) }
        }
    }

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, back)
        Server.start(applicationContext) // first, so it gets going while the picture is read
        saving = saved?.getString("saving")
        File(cacheDir, "camera").deleteRecursively() // the last shot is saved by now, or was abandoned
        setRecentsScreenshotEnabled(false) // Money and journals don't belong in the app switcher.
        status = TextView(this).apply { gravity = Gravity.CENTER; textSize = 18f; setText(R.string.app_name) }
        val dark = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
        status.setTextColor(if (dark) 0xFFDDE1E8.toInt() else 0xFF20252E.toInt())
        // The same ground as the page, so the strip behind the clock never looks like a separate bar.
        val window = FrameLayout(this).apply { setBackgroundColor(if (dark) 0xFF14171C.toInt() else 0xFFF1F3F5.toInt()) }
        root = FrameLayout(this).apply { addView(status, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT)) }
        picture = openingPicture()?.also { window.addView(it, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT)); status.text = "" }
        window.addView(root, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        // Keep the page clear of the camera, gesture bar and keyboard.
        root.setOnApplyWindowInsetsListener { v, insets ->
            val i = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
            v.setPadding(i.left, i.top, i.right, i.bottom)
            WindowInsets.CONSUMED
        }
        setContentView(window)
        waitForServer()
    }

    private fun waitForServer() {
        when (Server.state) {
            Server.State.STARTING -> root.postDelayed(::waitForServer, 40)
            Server.State.READY -> open()
            Server.State.FAILED -> { hidePicture(); status.text = "Atlas couldn't start. Your data has not been changed.\nClose the app completely and open it again." }
        }
    }

    /** The next picture in line each time Atlas opens, behind everything until the first page shows. None in a shared copy. */
    private fun openingPicture(): ImageView? {
        val kept = File(filesDir, "opening") // from a copy that had them, before it updated itself
        val own = assets.list("opening").orEmpty().sorted()
        val names = own.ifEmpty { kept.list().orEmpty().sorted() }
        if (names.isEmpty()) return null
        val prefs = getSharedPreferences("opening", MODE_PRIVATE)
        val turn = prefs.getInt("next", 0) % names.size
        prefs.edit().putInt("next", turn + 1).apply()
        fun read(options: BitmapFactory.Options) = (if (own.isEmpty()) File(kept, names[turn]).inputStream() else assets.open("opening/${names[turn]}")).use { BitmapFactory.decodeStream(it, null, options) }
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }.also { read(it) }
        // A camera photo at full size could use up the memory Atlas needs to start.
        var shrink = 1
        while (size.outWidth / (shrink * 2) >= resources.displayMetrics.widthPixels && size.outHeight / (shrink * 2) >= resources.displayMetrics.heightPixels) shrink *= 2
        val bitmap = read(BitmapFactory.Options().apply { inSampleSize = shrink }) ?: return null
        return ImageView(this).apply { scaleType = ImageView.ScaleType.CENTER_CROP; setImageBitmap(bitmap); contentDescription = "Atlas is opening" }
    }

    private fun hidePicture() {
        val view = picture ?: return
        picture = null
        view.animate().alpha(0f).setDuration(200).withEndAction { (view.parent as? FrameLayout)?.removeView(view); view.setImageDrawable(null) }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun open() {
        if (isDestroyed) return
        WebView.setWebContentsDebuggingEnabled(applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        val view = WebView(this)
        view.setBackgroundColor(Color.TRANSPARENT) // so the picture, or the ground, shows until the page does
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
                if (url.toString() == "atlas://feedback") { feedback(); return true }
                if (url.toString().startsWith("atlas://updates/")) { updates(url.lastPathSegment); return true }
                if (url.toString().startsWith("${Server.ORIGIN}/")) return false
                if (url.scheme == "https" || url.scheme == "http") {
                    try { startActivity(Intent(Intent.ACTION_VIEW, url)) } catch (_: ActivityNotFoundException) { }
                }
                return true
            }

            override fun onPageCommitVisible(v: WebView, url: String) { hidePicture(); tellNotifications(); tellUpdates() }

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
                try { startActivityForResult(if (wantsCamera) cameraIntent() else params.createIntent(), PICK) } catch (_: ActivityNotFoundException) { picking = null; return false }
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
            thread { Reminders.sync(applicationContext) } // an update or a restored backup may have changed them
        }
        web = view
        root.removeView(status)
        root.addView(view, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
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

    /** Let the Reminders page show whether Android will let them through. */
    private fun tellNotifications() {
        web?.evaluateJavascript("window.__atlasNotify='${if (mayNotify) "granted" else "default"}';dispatchEvent(new Event('atlas-notify'))", null)
    }

    /** Android asks at most twice; after that the only way is its settings screen, so go there. */
    private fun askNotifications() {
        val prefs = getSharedPreferences("asked", MODE_PRIVATE)
        if (mayNotify) return tellNotifications()
        if (prefs.getBoolean("notifications", false) && !shouldShowRequestPermissionRationale(POST_NOTIFICATIONS)) {
            startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
        } else {
            prefs.edit().putBoolean("notifications", true).apply()
            requestPermissions(arrayOf(POST_NOTIFICATIONS), NOTIFY)
        }
    }

    /** Let the Settings page show whether Atlas updates itself. `news` is only ever our own words and a version number. */
    private fun tellUpdates(news: String? = null) {
        val state = if (Updates.on(this)) "on" else if (Updates.wanted(this)) "blocked" else "off"
        val version = packageManager.getPackageInfo(packageName, 0).versionName
        web?.evaluateJavascript("window.__atlasUpdates='$state';window.__atlasVersion='$version';${if (news == null) "" else "window.__atlasUpdateNews=${JSONObject.quote(news)};"}dispatchEvent(new Event('atlas-updates'))", null)
    }

    private fun updates(what: String?) {
        when (what) {
            "on" -> {
                Updates.want(this, true)
                if (!Updates.on(this)) startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
            }
            "off" -> Updates.want(this, false)
            "check" -> {
                tellUpdates("Looking for a new version.")
                thread {
                    val tell = { news: String -> runOnUiThread { tellUpdates(news) } }
                    try { Updates.update(applicationContext, { false }, tell) } catch (e: Exception) { android.util.Log.e("atlas", "update failed", e); tell("That didn't work. Check your internet and try again.") }
                }
                return
            }
        }
        tellUpdates()
    }

    /** A restored database is swapped in when Atlas starts, so start it again. */
    private fun restart() {
        startActivity(Intent.makeRestartActivityTask(ComponentName(this, MainActivity::class.java)))
        Runtime.getRuntime().exit(0)
    }

    /** After "Reset Atlas": forget what the window itself kept (drafts, choices) and the old reminders too. */
    private fun reset() {
        Reminders.clear(this)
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
        if (request != PICK) return
        val taken = shot
        shot = null
        picking?.onReceiveValue(
            if (taken == null) WebChromeClient.FileChooserParams.parseResult(result, intent)
            else if (result == RESULT_OK) arrayOf(taken) else null,
        )
        picking = null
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
        Updates.schedule(this)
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
        const val NOTIFY = 4

        /** Busy = something typed on the page still showing, or a recording that isn't saved. Then Atlas must not quit. */
        const val BUSY_JS = """
            (() => {
              let typed = "";
              addEventListener("input", () => { typed = location.href; }, true);
              addEventListener("submit", () => { typed = ""; }, true);
              window.__atlasBusy = () => typed === location.href || document.documentElement.dataset.unsaved === "1";
            })();"""
    }
}
