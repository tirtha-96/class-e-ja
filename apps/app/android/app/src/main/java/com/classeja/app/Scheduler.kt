package com.classeja.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

/** Owns every alarm. Works from the stored snapshot, so the web app does not need to run. */
object Scheduler {
    private const val PREFS = "schedule"
    private const val KEY_SNAPSHOT = "snapshot"
    private const val KEY_CHECKED = "checkedAt"

    /** More than a busy day, and far below Android's limit of 500 alarms per app. */
    private const val WAKE_UPS = 24
    private const val WIDGET_REQUEST = 1000
    private const val OPEN_REQUEST = 1001

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun load(context: Context): Snapshot? {
        val json = prefs(context).getString(KEY_SNAPSHOT, null) ?: return null
        return runCatching { Snapshot.parse(json) }
            .onFailure { Log.e("ClassEJa", "Stored schedule is unreadable", it) }
            .getOrNull()
    }

    /** Stores a new schedule, or clears it with null. Throws if the JSON is not valid. */
    @Synchronized
    fun save(context: Context, json: String?) {
        json?.let { Snapshot.parse(it) }
        prefs(context).edit().apply {
            if (json == null) remove(KEY_SNAPSHOT) else putString(KEY_SNAPSHOT, json)
            // Reminders from before the first snapshot were never meant to be shown.
            if (!prefs(context).contains(KEY_CHECKED)) putLong(KEY_CHECKED, now())
            commit()
        }
        refresh(context)
    }

    /** Shows what is due and sets the next alarms. Safe to call at any time, any number of times. */
    @Synchronized
    fun refresh(context: Context) {
        val now = now()
        val snapshot = load(context)
        if (snapshot != null) {
            // A clock moved backwards must not silence everything until it catches up.
            val since = prefs(context).getLong(KEY_CHECKED, now).coerceAtMost(now)
            Notifications.createChannels(context, snapshot.channels)
            snapshot.due(since, now).forEach { Notifications.show(context, it) }
        }
        prefs(context).edit().putLong(KEY_CHECKED, now).commit()

        val alarms = context.getSystemService(AlarmManager::class.java)
        val wakeUps = snapshot?.wakeUps(now, WAKE_UPS).orEmpty()
        for (slot in 0 until WAKE_UPS) {
            val intent = alarmIntent(context, slot)
            val wakeUp = wakeUps.getOrNull(slot)
            if (wakeUp == null) alarms.cancel(intent) else set(context, alarms, wakeUp, intent)
        }

        val widgetIntent = alarmIntent(context, WIDGET_REQUEST)
        if (snapshot == null) {
            alarms.cancel(widgetIntent)
        } else {
            // Plain RTC: the widget can wait until the screen is on.
            val at = snapshot.nextBoundary(now)
            if (canBeExact(context)) alarms.setExact(AlarmManager.RTC, at, widgetIntent)
            else alarms.set(AlarmManager.RTC, at, widgetIntent)
        }
    }

    fun canBeExact(context: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
            context.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

    private fun set(
        context: Context,
        alarms: AlarmManager,
        wakeUp: Pair<Long, Boolean>,
        intent: PendingIntent,
    ) {
        val (at, isFirstClass) = wakeUp
        when {
            !canBeExact(context) ->
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
            // A real alarm: shown by the system clock and never delayed by battery saving.
            isFirstClass ->
                alarms.setAlarmClock(AlarmManager.AlarmClockInfo(at, openApp(context)), intent)
            else -> alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
        }
    }

    private fun alarmIntent(context: Context, request: Int): PendingIntent =
        PendingIntent.getBroadcast(
            context,
            request,
            Intent(context, AlarmReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    fun openApp(context: Context): PendingIntent =
        PendingIntent.getActivity(
            context,
            OPEN_REQUEST,
            Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    private fun now() = System.currentTimeMillis()
}
