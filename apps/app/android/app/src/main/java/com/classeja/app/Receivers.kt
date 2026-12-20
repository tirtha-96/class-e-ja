package com.classeja.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Runs at each reminder and at each class boundary. */
class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Scheduler.refresh(context)
        // Keeps the process alive until the widgets are drawn.
        val pending = goAsync()
        Widgets.refresh(context) { pending.finish() }
    }
}

/**
 * Android drops alarms on reboot and app update, and stored local times mean something else after a
 * clock or timezone change. Granting exact alarms also needs a new start.
 */
class RescheduleReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action !in ACTIONS) return
        Scheduler.refresh(context)
        val pending = goAsync()
        Widgets.refresh(context) { pending.finish() }
    }

    private companion object {
        val ACTIONS =
            setOf(
                Intent.ACTION_BOOT_COMPLETED,
                Intent.ACTION_MY_PACKAGE_REPLACED,
                Intent.ACTION_TIME_CHANGED,
                Intent.ACTION_TIMEZONE_CHANGED,
                "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED",
            )
    }
}
