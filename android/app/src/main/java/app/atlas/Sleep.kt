package app.atlas

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Process
import android.os.SystemClock
import kotlin.concurrent.thread

/**
 * Atlas needs about 360 MB while open and nothing while closed. After a few minutes out of
 * sight it saves and quits completely; until then switching back is instant.
 */
class Sleep : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (!Server.started || visible) return
        if (Updates.busy || Copies.busy) return later(context) // quitting would cut the download or the copy off
        val pending = goAsync()
        thread {
            Server.flush()
            pending.finish()
            if (!visible) Process.killProcess(Process.myPid())
        }
    }

    companion object {
        private const val WARM_MS = 5 * 60_000L
        @Volatile var visible = false

        private fun alarm(context: Context) =
            PendingIntent.getBroadcast(context, 0, Intent(context, Sleep::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

        // Android freezes hidden apps, so a timer inside Atlas would never fire. This does not wake a sleeping phone.
        fun later(context: Context) = context.getSystemService(AlarmManager::class.java)
            .set(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + WARM_MS, alarm(context))

        fun cancel(context: Context) = context.getSystemService(AlarmManager::class.java).cancel(alarm(context))
    }
}
