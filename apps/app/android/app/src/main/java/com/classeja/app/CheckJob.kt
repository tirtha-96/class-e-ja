package com.classeja.app

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context

/**
 * A second way to wake up. Some phones throw away alarms of closed apps, and Android removes them all
 * when the exact-alarm permission is taken back, without telling the app. This job finds that out,
 * shows what was held back and sets the alarms again.
 */
class CheckJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        Scheduler.refresh(this)
        Widgets.refresh(this) { jobFinished(params, false) }
        return true
    }

    override fun onStopJob(params: JobParameters) = false

    companion object {
        private const val ID = 1
        private const val EVERY_MILLIS = 30 * 60_000L

        /** Safe to call often: a job that is already waiting keeps its time. */
        fun schedule(context: Context) {
            val jobs = context.getSystemService(JobScheduler::class.java)
            if (jobs.getPendingJob(ID) != null) return
            jobs.schedule(
                JobInfo.Builder(ID, ComponentName(context, CheckJob::class.java))
                    .setPeriodic(EVERY_MILLIS)
                    .setPersisted(true)
                    .build()
            )
        }
    }
}
