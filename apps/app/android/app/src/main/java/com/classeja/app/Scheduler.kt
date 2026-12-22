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
    private const val KEY_MISSED = "missed"
    private const val KEY_TEST_SHOWN = "testShownAt"

    /** Later than this, a reminder was held back by the phone. */
    private const val LATE_MILLIS = 3 * 60_000L

    /** More than a busy day, and far below Android's limit of 500 alarms per app. */
    private const val WAKE_UPS = 24
    private const val BACKUP_REQUEST = 100
    private const val WIDGET_REQUEST = 1000
    private const val OPEN_REQUEST = 1001
    private const val TEST_REQUEST = 1002

    /** The shortest window Android allows. */
    private const val WINDOW_MILLIS = 10 * 60_000L
    private const val TEST_DELAY = 10_000L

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
        // The new schedule leaves out what is already due, so show that first. It matters when the
        // app is opened before a delayed alarm went off.
        refresh(context)
        prefs(context).edit().apply {
            if (json == null) remove(KEY_SNAPSHOT) else putString(KEY_SNAPSHOT, json)
            // Reminders from before the first snapshot were never meant to be shown.
            if (!prefs(context).contains(KEY_CHECKED)) putLong(KEY_CHECKED, now())
            commit()
        }
        refresh(context)
    }

    /**
     * Shows what is due and sets the next alarms. Safe to call at any time, any number of times.
     * [countLate] is off after a restart or clock change: then a late reminder is not the app's fault.
     */
    @Synchronized
    fun refresh(context: Context, countLate: Boolean = true) {
        val now = now()
        val snapshot = load(context)
        if (snapshot != null) {
            // A clock moved backwards must not silence everything until it catches up.
            val since = prefs(context).getLong(KEY_CHECKED, now).coerceAtMost(now)
            Notifications.createChannels(context, snapshot.channels)
            val headStart = headStart(context)
            snapshot.due(since, now, headStart).forEach {
                Notifications.show(context, it, snapshot.labels["stop"])
            }
            // Phones that stop apps in the background make alarms come late or not at all. Counting
            // that is the only way to notice it on phones we cannot test.
            val late = snapshot.late(since, now, headStart + LATE_MILLIS)
            if (countLate && late > 0) {
                prefs(context).edit().putInt(KEY_MISSED, missed(context) + late).commit()
            }
        }
        prefs(context).edit().putLong(KEY_CHECKED, now).commit()

        val alarms = context.getSystemService(AlarmManager::class.java)
        val wakeUps = snapshot?.wakeUps(now, WAKE_UPS, headStart(context)).orEmpty()
        for (slot in 0 until WAKE_UPS) {
            val intent = alarmIntent(context, slot)
            val backup = alarmIntent(context, BACKUP_REQUEST + slot)
            alarms.cancel(intent)
            alarms.cancel(backup)
            wakeUps.getOrNull(slot)?.let { set(context, alarms, it, intent, backup) }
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

    /** Reminders since the last time the user looked that came late or never. */
    fun missed(context: Context) = prefs(context).getInt(KEY_MISSED, 0)

    fun clearMissed(context: Context) = prefs(context).edit().remove(KEY_MISSED).commit()

    /** When a test notification last went out through the alarm, or 0. */
    fun testShownAt(context: Context) = prefs(context).getLong(KEY_TEST_SHOWN, 0)

    fun markTestShown(context: Context) =
        prefs(context).edit().putLong(KEY_TEST_SHOWN, now()).commit()

    /** Half the window, so a reminder comes at most five minutes early or late. */
    private fun headStart(context: Context) = if (canBeExact(context)) 0 else WINDOW_MILLIS / 2

    /** Sends a sample through the same path as a real reminder, so it proves that path works. */
    fun test(context: Context, reminder: Snapshot.Reminder) {
        val at = now() + TEST_DELAY
        if (!canBeExact(context)) {
            // Android could hold it back for minutes, which would look like a failure.
            Notifications.show(context, reminder, load(context)?.labels?.get("stop"))
            return
        }
        val intent =
            Intent(context, AlarmReceiver::class.java)
                .addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
                .putExtra(AlarmReceiver.TEST_CHANNEL, reminder.channel)
                .putExtra(AlarmReceiver.TEST_TITLE, reminder.title)
                .putExtra(AlarmReceiver.TEST_BODY, reminder.body)
        val pending =
            PendingIntent.getBroadcast(
                context,
                TEST_REQUEST,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        val alarms = context.getSystemService(AlarmManager::class.java)
        if (reminder.isAlarm) {
            alarms.setAlarmClock(AlarmManager.AlarmClockInfo(at, openApp(context)), pending)
        } else {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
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
        backup: PendingIntent,
    ) {
        val (at, isAlarm) = wakeUp
        when {
            !canBeExact(context) -> {
                // Without the permission Android picks a moment in the next ten minutes.
                // A window does not work while the phone sleeps deeply; the backup does.
                alarms.setWindow(AlarmManager.RTC_WAKEUP, at, WINDOW_MILLIS, intent)
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, backup)
            }
            // A real alarm: shown by the system clock and never delayed by battery saving.
            isAlarm ->
                alarms.setAlarmClock(AlarmManager.AlarmClockInfo(at, openApp(context)), intent)
            else -> alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
        }
    }

    private fun alarmIntent(context: Context, request: Int): PendingIntent =
        PendingIntent.getBroadcast(
            context,
            request,
            // In the foreground queue, a busy phone delivers it without delay.
            Intent(context, AlarmReceiver::class.java).addFlags(Intent.FLAG_RECEIVER_FOREGROUND),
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
