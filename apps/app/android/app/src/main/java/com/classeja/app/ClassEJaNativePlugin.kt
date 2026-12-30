package com.classeja.app

import android.Manifest
import android.app.AppOpsManager
import android.os.Process
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.drawable.Drawable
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
    private class TwoColors(private val top: Int, private val bottom: Int) : Drawable() {
        private val paint = Paint()

        override fun draw(canvas: Canvas) {
            val middle = bounds.exactCenterY()
            paint.color = top
            canvas.drawRect(0f, 0f, bounds.right.toFloat(), middle, paint)
            paint.color = bottom
            canvas.drawRect(0f, middle, bounds.right.toFloat(), bounds.bottom.toFloat(), paint)
        }

        override fun setAlpha(alpha: Int) = Unit

        override fun setColorFilter(filter: ColorFilter?) = Unit

        @Deprecated("Deprecated in Java")
        override fun getOpacity() = PixelFormat.OPAQUE
    }

    private var windowColors: TwoColors? = null

    /** Capacitor sets its own background after turning the phone, one step later. Ours comes after. */
    override fun handleOnConfigurationChanged(newConfig: Configuration) {
        super.handleOnConfigurationChanged(newConfig)
        val window = activity.window.decorView
        window.post { window.post { showWindowColors() } }
    }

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

    /** Android's own question whether this app may keep running in the background. */
    @PluginMethod
    fun requestUnrestricted(call: PluginCall) {
        val power = context.getSystemService(PowerManager::class.java)
        if (!power.isIgnoringBatteryOptimizations(context.packageName)) {
            open(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, packageUri()))
        }
        call.resolve()
    }

    /** Opens the settings of a channel the user made silent. */
    @PluginMethod
    fun openChannelSettings(call: PluginCall) {
        open(
            Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                .putExtra(Settings.EXTRA_CHANNEL_ID, Notifications.silenced(context))
        )
        call.resolve()
    }

    /** Opens the phone maker's own "autostart" screen, or the app details where there is none. */
    @PluginMethod
    fun openBackgroundSettings(call: PluginCall) {
        val opened =
            AUTOSTART_SCREENS.any { (app, screen) ->
                runCatching { activity.startActivity(Intent().setClassName(app, screen)) }.isSuccess
            }
        if (!opened) open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri()))
        call.resolve()
    }

    @PluginMethod
    fun sendTest(call: PluginCall) {
        val now = System.currentTimeMillis()
        Scheduler.test(
            context,
            Snapshot.Reminder(
                channel =
                    if (call.getBoolean("alarm", false) == true) Snapshot.ALARM
                    else Snapshot.CLASSES,
                group = "test",
                at = now,
                until = now + 60_000,
                title = call.getString("title").orEmpty(),
                body = call.getString("body").orEmpty(),
            ),
        )
        call.resolve()
    }

    /**
     * Colors the strips behind the status and navigation bars. Newer WebViews draw there
     * themselves; on older ones this makes the page look just as complete.
     */
    @PluginMethod
    fun setWindowColors(call: PluginCall) {
        val top = Color.parseColor(call.getString("top"))
        val bottom = Color.parseColor(call.getString("bottom"))
        activity.runOnUiThread {
            windowColors = TwoColors(top, bottom)
            showWindowColors()
            call.resolve()
        }
    }

    /**
     * A new background makes Android forget the room it left for the system bars, and the app's menu
     * then lies under Android's own buttons. So that room is asked for again every time.
     */
    private fun showWindowColors() {
        val window = activity.window.decorView
        windowColors?.let { window.background = it }
        window.requestApplyInsets()
    }

    @PluginMethod
    fun clearMissed(call: PluginCall) {
        Scheduler.clearMissed(context)
        call.resolve(status())
    }

    /**
     * Xiaomi's own autostart switch, which Android cannot see. Null when it cannot be read, as on
     * every other phone.
     */
    private fun miuiAutostart(): Boolean? {
        if (!Build.MANUFACTURER.lowercase().let { it == "xiaomi" || it == "redmi" || it == "poco" }) {
            return null
        }
        return runCatching {
                val ops = context.getSystemService(AppOpsManager::class.java)
                val check =
                    AppOpsManager::class
                        .java
                        .getMethod(
                            "checkOpNoThrow",
                            Int::class.javaPrimitiveType,
                            Int::class.javaPrimitiveType,
                            String::class.java,
                        )
                check.invoke(ops, MIUI_AUTOSTART, Process.myUid(), context.packageName) ==
                    AppOpsManager.MODE_ALLOWED
            }
            .getOrNull()
    }

    @PluginMethod
    fun checkUpdate(call: PluginCall) {
        background(call) {
            val release = Updater.latest(context)
            val current = Updater.currentVersion(context)
            JSObject()
                .put("current", current)
                .put("latest", release.version)
                .put("available", Updater.isNewer(release.version, current))
                .put("notes", release.notes)
        }
    }

    /** Downloads the newest release, then opens Android's installer for it. */
    @PluginMethod
    fun installUpdate(call: PluginCall) {
        if (!Updater.canInstall(context)) {
            open(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, packageUri()))
            call.resolve(JSObject().put("needsPermission", true))
            return
        }
        background(call) {
            val release = Updater.latest(context)
            val apk =
                Updater.download(context, release) {
                    notifyListeners("updateProgress", JSObject().put("percent", it))
                }
            Updater.install(context, apk)
            JSObject().put("needsPermission", false)
        }
    }

    @PluginMethod
    fun saveToDownloads(call: PluginCall) {
        val saved =
            Updater.saveToDownloads(
                context,
                call.getString("name").orEmpty(),
                call.getString("text").orEmpty(),
            )
        call.resolve(JSObject().put("saved", saved))
    }

    /** Runs network work off the main thread. Failures reach the app as a rejected promise. */
    private fun background(call: PluginCall, work: () -> JSObject) {
        Thread {
                try {
                    call.resolve(work())
                } catch (error: Exception) {
                    call.reject(error.message ?: "Update failed", error)
                }
            }
            .start()
    }

    /** Asks the home screen to add the widget. */
    @PluginMethod
    fun addWidget(call: PluginCall) {
        val widgets = context.getSystemService(AppWidgetManager::class.java)
        val asked =
            widgets.isRequestPinAppWidgetSupported &&
                widgets.requestPinAppWidget(widget(), null, null)
        call.resolve(JSObject().put("asked", asked))
    }

    private fun widget() = ComponentName(context, NextClassWidgetReceiver::class.java)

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
            .put("silenced", Notifications.silenced(context) != null)
            .put(
                "hasWidget",
                context
                    .getSystemService(AppWidgetManager::class.java)
                    .getAppWidgetIds(widget())
                    .isNotEmpty(),
            )
            .put("manufacturer", Build.MANUFACTURER.lowercase())
            .put("missed", Scheduler.missed(context))
            .put("testShownAt", Scheduler.testShownAt(context))
            .put("autostart", miuiAutostart())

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

    private companion object {
        /** MIUI's private operation number for its autostart switch. */
        const val MIUI_AUTOSTART = 10008

        /** Phones that keep apps from starting in the background until the user allows it here. */
        val AUTOSTART_SCREENS =
            listOf(
                "com.miui.securitycenter" to
                    "com.miui.permcenter.autostart.AutoStartManagementActivity",
                "com.coloros.safecenter" to
                    "com.coloros.safecenter.startupapp.StartupAppListActivity",
                "com.oplus.safecenter" to
                    "com.oplus.safecenter.startupapp.view.StartupAppListActivity",
                "com.oppo.safe" to "com.oppo.safe.permission.startup.StartupAppListActivity",
                "com.vivo.permissionmanager" to
                    "com.vivo.permissionmanager.activity.BgStartUpManagerActivity",
                "com.iqoo.secure" to "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager",
                "com.huawei.systemmanager" to
                    "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity",
                "com.transsion.phonemaster" to
                    "com.cyin.himgr.autostart.AutoStartActivity",
                "com.hihonor.systemmanager" to
                    "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity",
                "com.huawei.systemmanager" to
                    "com.huawei.systemmanager.optimize.process.ProtectActivity",
                "com.oneplus.security" to
                    "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity",
                "com.meizu.safe" to "com.meizu.safe.permission.SmartBGActivity",
                "com.asus.mobilemanager" to "com.asus.mobilemanager.autostart.AutoStartActivity",
                "com.samsung.android.lool" to
                    "com.samsung.android.sm.battery.ui.BatteryActivity",
            )
    }
}
