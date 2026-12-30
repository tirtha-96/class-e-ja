package com.classeja.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Runs at each reminder and class boundary, for a test, and when an alarm is stopped. */
class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == STOP) {
            intent.data?.schemeSpecificPart?.let { Notifications.cancel(context, it) }
            return
        }
        intent.getStringExtra(TEST_CHANNEL)?.let { channel ->
            Scheduler.markTestShown(context)
            val now = System.currentTimeMillis()
            Notifications.show(
                context,
                Snapshot.Reminder(
                    channel = channel,
                    group = "test",
                    at = now,
                    until = now + 60_000,
                    title = intent.getStringExtra(TEST_TITLE).orEmpty(),
                    body = intent.getStringExtra(TEST_BODY).orEmpty(),
                ),
                Scheduler.load(context)?.labels?.get("stop"),
            )
            return
        }
        Scheduler.refresh(context)
        // Keeps the process alive until the widget is drawn.
        val pending = goAsync()
        Widgets.refresh(context) { pending.finish() }
    }

    companion object {
        const val STOP = "com.classeja.app.STOP"
        const val TEST_CHANNEL = "testChannel"
        const val TEST_TITLE = "testTitle"
        const val TEST_BODY = "testBody"
    }
}

/**
 * Android drops alarms on reboot and app update, and stored local times mean something else after a
 * clock or timezone change. Granting exact alarms also needs a new start.
 */
class RescheduleReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action !in ACTIONS) return
        Scheduler.refresh(context, countLate = false)
        CheckJob.schedule(context)
        val pending = goAsync()
        Widgets.refresh(context) { pending.finish() }
    }

    private companion object {
        val ACTIONS =
            setOf(
                Intent.ACTION_BOOT_COMPLETED,
                // Some phones send only this after a fast restart.
                "android.intent.action.QUICKBOOT_POWERON",
                Intent.ACTION_MY_PACKAGE_REPLACED,
                Intent.ACTION_TIME_CHANGED,
                Intent.ACTION_TIMEZONE_CHANGED,
                "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED",
            )
    }
}
