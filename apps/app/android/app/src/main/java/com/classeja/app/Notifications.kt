package com.classeja.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat

object Notifications {
    /** An alarm nobody stops goes quiet after this long. */
    private const val ALARM_MILLIS = 2 * 60_000L
    private const val ID = 1

    /** Channels of version 1.0.2 and older. Android keeps them until they are deleted. */
    private val OLD_CHANNELS = listOf("class", "firstClass")

    private fun manager(context: Context) =
        context.getSystemService(NotificationManager::class.java)

    /** Creates the channels, or renames them after a language change. */
    fun createChannels(context: Context, names: Map<String, String>) {
        val manager = manager(context)
        OLD_CHANNELS.forEach(manager::deleteNotificationChannel)
        manager.createNotificationChannels(
            names.map { (id, name) ->
                // High importance is what makes a notification pop up over other apps.
                NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH).apply {
                    enableLights(true)
                    enableVibration(true)
                    lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                    if (id == Snapshot.ALARM) {
                        vibrationPattern = longArrayOf(0, 700, 500, 700, 500, 700, 500)
                        setSound(
                            alarmSound(),
                            AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_ALARM)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build(),
                        )
                    } else {
                        vibrationPattern = longArrayOf(0, 250, 150, 250)
                    }
                }
            }
        )
    }

    /** Some phones have no alarm sound set, and then the ringtone still wakes people up. */
    private fun alarmSound(): Uri? =
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)

    fun allowed(context: Context): Boolean =
        manager(context).areNotificationsEnabled() &&
            (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) ==
                    PackageManager.PERMISSION_GRANTED)

    /** The first channel the user made silent or turned off, which stops pop-ups. */
    fun silenced(context: Context): String? =
        listOf(Snapshot.CLASSES, Snapshot.ALARM, Snapshot.EXAM).firstOrNull { id ->
            val channel = manager(context).getNotificationChannel(id)
            channel != null && channel.importance < NotificationManager.IMPORTANCE_HIGH
        }

    fun cancel(context: Context, group: String) = manager(context).cancel(group, ID)

    /** [stopLabel] comes from the app, because its language can differ from the phone's. */
    fun show(context: Context, reminder: Snapshot.Reminder, stopLabel: String?) {
        if (!allowed(context)) return
        val timeout =
            if (reminder.isAlarm) ALARM_MILLIS else reminder.until - System.currentTimeMillis()
        val builder =
            NotificationCompat.Builder(context, reminder.channel)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(0xFF4F46E5.toInt())
                .setContentTitle(reminder.title)
                .setContentText(reminder.body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(reminder.body))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(
                    if (reminder.isAlarm) NotificationCompat.CATEGORY_ALARM
                    else NotificationCompat.CATEGORY_REMINDER
                )
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setWhen(reminder.at)
                .setShowWhen(true)
                .setContentIntent(Scheduler.openApp(context))
                .setTimeoutAfter(timeout)
                .setAutoCancel(true)
        if (reminder.isAlarm) {
            val label = stopLabel ?: context.getString(R.string.alarm_stop)
            builder.addAction(0, label, stop(context, reminder.group))
        }
        val notification = builder.build()
        // Repeats the sound until the notification is opened, dismissed or times out.
        if (reminder.isAlarm) notification.flags = notification.flags or Notification.FLAG_INSISTENT
        // An update in place would stay quiet, so the older one goes first.
        cancel(context, reminder.group)
        manager(context).notify(reminder.group, ID, notification)
    }

    private fun stop(context: Context, group: String): PendingIntent =
        PendingIntent.getBroadcast(
            context,
            0,
            // The group is in the address, because Android ignores extras when it compares intents.
            Intent(context, AlarmReceiver::class.java)
                .setAction(AlarmReceiver.STOP)
                .setData(Uri.fromParts("alarm", group, null)),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
}
