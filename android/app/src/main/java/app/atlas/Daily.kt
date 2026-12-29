package app.atlas

import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context

/**
 * Work Atlas does by itself about once a day, on Wi-Fi, with the app closed. Android picks the moment and tries again
 * if it fails. To add one: a JobService like Copies, its line in the manifest, a number here that is never reused, and
 * a switch that starts off. The job wakes only its own class, not Atlas's server, so it reads files or sends one request.
 */
object Daily {
    const val UPDATES = 1
    const val COPIES = 2

    fun set(context: Context, id: Int, work: Class<out JobService>, on: Boolean, onlyIdle: Boolean = false) {
        val jobs = context.getSystemService(JobScheduler::class.java)
        if (!on) return jobs.cancel(id)
        if (jobs.getPendingJob(id) != null) return
        jobs.schedule(
            JobInfo.Builder(id, ComponentName(context, work)).setPeriodic(24 * 3_600_000L)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED).setRequiresDeviceIdle(onlyIdle).setRequiresBatteryNotLow(true).setPersisted(true).build(),
        )
    }
}
