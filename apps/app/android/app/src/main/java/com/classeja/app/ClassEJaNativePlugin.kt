package com.classeja.app

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

@CapacitorPlugin(
    name = "ClassEJaNative",
    permissions =
        [Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS])],
)
class ClassEJaNativePlugin : Plugin() {
    /** Permissions change in system settings, outside the app, so report again on every return. */
    override fun handleOnResume() {
        notifyListeners("statusChanged", status())
    }

    @PluginMethod
    fun setSnapshot(call: PluginCall) {
        try {
            Scheduler.save(context, call.getString("snapshot"))
            Widgets.refresh(context)
            call.resolve()
        } catch (error: Exception) {
            call.reject("Invalid snapshot", error)
        }
    }

    @PluginMethod fun getStatus(call: PluginCall) = call.resolve(status())

    @PluginMethod
    fun requestNotifications(call: PluginCall) {
        val canAsk =
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                getPermissionState("notifications") != PermissionState.DENIED
        if (Notifications.allowed(context)) {
            call.resolve(status())
        } else if (canAsk && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsAnswered")
        } else {
            // Android will not ask again, so only system settings can turn them on.
            open(
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
            )
            call.resolve(status())
        }
    }

    @PermissionCallback
    private fun notificationsAnswered(call: PluginCall) = call.resolve(status())

    @PluginMethod
    fun openExactAlarmSettings(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            open(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, packageUri()))
        }
        call.resolve()
    }

    @PluginMethod
    fun openAppSettings(call: PluginCall) {
        open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri()))
        call.resolve()
    }

    private fun status() =
        JSObject()
            .put("notifications", Notifications.allowed(context))
            .put("exactAlarms", Scheduler.canBeExact(context))
            .put(
                "batteryUnrestricted",
                context
                    .getSystemService(PowerManager::class.java)
                    .isIgnoringBatteryOptimizations(context.packageName),
            )
            .put("manufacturer", Build.MANUFACTURER.lowercase())

    private fun packageUri() = Uri.fromParts("package", context.packageName, null)

    private fun open(intent: Intent) {
        // A few phones lack one of these screens. Their app details page always exists.
        runCatching { activity.startActivity(intent) }
            .onFailure {
                activity.startActivity(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri())
                )
            }
    }
}
