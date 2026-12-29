package app.atlas

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.drawable.AnimatedVectorDrawable
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import java.io.File
import java.io.IOException

/** What shows while Atlas starts: the helm, or a picture of your own, with a few words and a line like a blade being drawn. */
@SuppressLint("ViewConstructor")
class Opening(context: Context, first: Boolean) : FrameLayout(context) {
    private val look = Look(context)
    private val picture = nextPicture()
    private val ink = if (picture == null) look.ink else 0xFFDDE1E8.toInt() // always on a dark fade there
    private val blade = context.getDrawable(R.drawable.blade) as AnimatedVectorDrawable
    private val line = ImageView(context)
    private val quote = words(17f)
    private val source = words(13f)
    private val note = words(13f)

    init {
        setBackgroundColor(look.ground)
        val art = ImageView(context).apply { contentDescription = "Atlas is opening" }
        if (picture == null) {
            // The size and place Android's own splash gives it, so one becomes the other.
            art.setImageResource(R.drawable.ic_mark_mono)
            look.accent?.let { art.setColorFilter(look.ink) }
            addView(art, FrameLayout.LayoutParams(dp(288), dp(288), Gravity.CENTER))
            if (resources.configuration.screenHeightDp < 480) art.alpha = 0.15f // on its side: the words need the room
        } else {
            art.scaleType = ImageView.ScaleType.CENTER_CROP
            art.setImageBitmap(picture)
            addView(art, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        }
        nextQuote()?.let { (text, from) -> quote.text = "“$text”"; source.text = from }
        source.alpha = 0.75f
        if (first) note.text = "Setting up, only this once" else note.visibility = View.GONE
        blade.setTint(look.accent ?: ink)
        line.setImageDrawable(blade)

        val block = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(32), dp(72), dp(32), resources.displayMetrics.heightPixels / 10)
            if (picture != null) background = GradientDrawable(GradientDrawable.Orientation.BOTTOM_TOP, intArrayOf(0xF214171C.toInt(), 0xCC14171C.toInt(), 0x0014171C))
            fun put(view: View, above: Int) = addView(view, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { topMargin = dp(above) })
            put(quote, 0); put(source, 6); put(line, 24); put(note, 16)
        }
        addView(block, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.BOTTOM))
        block.alpha = 0f
        block.animate().alpha(1f).setDuration(300)
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        if (ValueAnimator.areAnimatorsEnabled()) blade.start() // otherwise it stays a plain line
    }

    /** Atlas can't start: say so where the quote was. */
    fun fail(message: String) {
        quote.accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        quote.text = message
        blade.stop()
        for (view in listOf(source, line, note)) view.visibility = View.GONE
    }

    /** The page is there: fade away and give the memory back. */
    fun leave() {
        animate().alpha(0f).setDuration(200).withEndAction { blade.stop(); (parent as? ViewGroup)?.removeView(this) }
    }

    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()

    private fun words(size: Float) = TextView(context).apply { textSize = size; setTextColor(ink); gravity = Gravity.CENTER; maxWidth = dp(320); typeface = resources.getFont(R.font.chakra_petch) }

    /** Takes turns, so it is never the same twice in a row. */
    private fun turn(of: String, count: Int): Int {
        val prefs = context.getSharedPreferences("opening", Context.MODE_PRIVATE)
        val turn = prefs.getInt(of, 0) % count
        prefs.edit().putInt(of, turn + 1).apply()
        return turn
    }

    /** From src/lib/lines.ts, written out by android/server/build.mjs. */
    private fun nextQuote(): Pair<String, String>? {
        val all = try { context.assets.open("quotes.txt").bufferedReader().readLines().filter { '\t' in it } } catch (_: IOException) { return null }
        if (all.isEmpty()) return null
        return all[turn("quote", all.size)].let { it.substringBefore('\t') to it.substringAfter('\t') }
    }

    /** Your own pictures, in a personal copy. A shared one has none. */
    private fun nextPicture(): Bitmap? {
        val kept = File(context.filesDir, "opening") // from a copy that had them, before it updated itself
        val own = context.assets.list("opening").orEmpty().sorted()
        val names = own.ifEmpty { kept.list().orEmpty().sorted() }
        if (names.isEmpty()) return null
        val name = names[turn("next", names.size)]
        fun read(options: BitmapFactory.Options) = (if (own.isEmpty()) File(kept, name).inputStream() else context.assets.open("opening/$name")).use { BitmapFactory.decodeStream(it, null, options) }
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }.also { read(it) }
        // A camera photo at full size could use up the memory Atlas needs to start.
        var shrink = 1
        while (size.outWidth / (shrink * 2) >= resources.displayMetrics.widthPixels && size.outHeight / (shrink * 2) >= resources.displayMetrics.heightPixels) shrink *= 2
        return read(BitmapFactory.Options().apply { inSampleSize = shrink })
    }
}
