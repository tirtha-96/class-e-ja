package com.classeja.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat

object Notifications {
    /** An alarm nobody stops goes quiet after this long. */
    private const val ALARM_MILLIS = 2 * 60_000L

    /** Creates the channels, or renames them after a language change. */
    fun createChannels(context: Context, names: Map<String, String>) {
        val manager = context.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannels(
            names.map { (id, name) ->
                NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH).apply {
                    enableVibration(true)
                    if (id == Snapshot.FIRST_CLASS) {
                        setSound(
                            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                            AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_ALARM)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build(),
                        )
                    }
                }
            }
        )
    }

    fun allowed(context: Context): Boolean =
        context.getSystemService(NotificationManager::class.java).areNotificationsEnabled() &&
            (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) ==
                    PackageManager.PERMISSION_GRANTED)

    fun show(context: Context, reminder: Snapshot.Reminder) {
        if (!allowed(context)) return
        val isAlarm = reminder.kind == Snapshot.FIRST_CLASS
        val timeout =
            if (isAlarm) ALARM_MILLIS else reminder.until - System.currentTimeMillis()
        val notification =
            NotificationCompat.Builder(context, reminder.kind)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(0xFF4F46E5.toInt())
                .setContentTitle(reminder.title)
                .setContentText(reminder.body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(reminder.body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(
                    if (isAlarm) NotificationCompat.CATEGORY_ALARM
                    else NotificationCompat.CATEGORY_REMINDER
                )
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setContentIntent(Scheduler.openApp(context))
                .setTimeoutAfter(timeout)
                .setAutoCancel(true)
                .build()
        // Repeats the sound until the notification is opened, dismissed or times out.
        if (isAlarm) notification.flags = notification.flags or Notification.FLAG_INSISTENT
        context
            .getSystemService(NotificationManager::class.java)
            .notify(reminder.kind, reminder.at.hashCode(), notification)
    }
}
