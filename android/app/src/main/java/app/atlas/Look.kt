package app.atlas

import android.content.Context
import android.graphics.Color

/**
 * The colours of the story you follow, as the page last showed them, so what Android draws around the page matches it,
 * and so does the opening. Kept for light and dark apart. Without a story these are Atlas's own.
 */
class Look(private val context: Context) {
    private val kept = context.getSharedPreferences("look", Context.MODE_PRIVATE)
    private val mode = if (context.resources.configuration.isNightModeActive) "night" else "day"

    val ground get() = kept.getInt("ground $mode", context.getColor(R.color.ground))
    val ink get() = kept.getInt("ink $mode", context.getColor(R.color.ink))
    /** The line that moves while Atlas opens; null is the colour of the words. */
    val accent get() = if (kept.contains("accent $mode")) kept.getInt("accent $mode", 0) else null

    /** `from` is what MATCH_JS says: the story, or nothing, then three colours as "r, g, b". */
    fun keep(tale: String, from: List<String>) {
        val edit = kept.edit()
        if (tale != kept.getString("tale", "")) edit.clear().putString("tale", tale)
        if (tale.isNotEmpty()) for ((name, rgb) in listOf("ground", "ink", "accent").zip(from)) {
            val (r, g, b) = Regex("\\d+").findAll(rgb).map { it.value.toInt() }.toList().takeIf { it.size == 3 } ?: continue
            edit.putInt("$name $mode", Color.rgb(r, g, b))
        }
        edit.apply()
    }
}
