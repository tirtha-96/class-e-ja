package com.classeja.app

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import org.json.JSONObject

/**
 * Updates from GitHub releases. Android itself only installs an update signed with the same key as
 * the installed app, and keeps the app's data, so a routine survives every update.
 */
object Updater {
    private const val APK = "class-e-ja-update.apk"

    /** Only for tests: a file with another address to read the release from. */
    private const val SOURCE_OVERRIDE = "update-source.txt"

    data class Release(
        val version: String,
        val notes: String,
        val url: String,
        /** Lowercase hex, or empty when GitHub did not give one. */
        val sha256: String,
    )

    fun currentVersion(context: Context): String =
        context.packageManager.getPackageInfo(context.packageName, 0).versionName.orEmpty()

    /** The newest published release. Called on a background thread. */
    fun latest(context: Context): Release {
        val override = File(context.filesDir, SOURCE_OVERRIDE)
        val source =
            if (override.exists()) override.readText().trim()
            else "https://api.github.com/repos/${context.getString(R.string.update_repo)}/releases/latest"
        val json = JSONObject(fetch(source).bufferedReader().use { it.readText() })
        val assets = json.getJSONArray("assets")
        val apk =
            (0 until assets.length())
                .map { assets.getJSONObject(it) }
                .first { it.getString("name").endsWith(".apk") }
        return Release(
            version = json.getString("tag_name").removePrefix("v"),
            notes = json.optString("body"),
            url = apk.getString("browser_download_url"),
            sha256 = apk.optString("digest").removePrefix("sha256:").lowercase(),
        )
    }

    /** True when [latest] is a higher version than [current], like 1.10.0 over 1.9.2. */
    fun isNewer(latest: String, current: String): Boolean {
        val parse = { v: String -> v.split('.', '-').map { it.toIntOrNull() ?: 0 } }
        val (a, b) = parse(latest) to parse(current)
        for (i in 0 until maxOf(a.size, b.size)) {
            val diff = a.getOrElse(i) { 0 } - b.getOrElse(i) { 0 }
            if (diff != 0) return diff > 0
        }
        return false
    }

    /** Downloads the APK. Rejects a file whose checksum differs from the one GitHub published. */
    fun download(context: Context, release: Release, progress: (Int) -> Unit): File {
        val target = File(context.cacheDir, APK)
        val digest = MessageDigest.getInstance("SHA-256")
        val connection = open(release.url)
        val total = connection.contentLengthLong
        connection.inputStream.use { input ->
            target.outputStream().use { output ->
                val buffer = ByteArray(64 * 1024)
                var done = 0L
                var lastPercent = -1
                while (true) {
                    val read = input.read(buffer)
                    if (read < 0) break
                    output.write(buffer, 0, read)
                    digest.update(buffer, 0, read)
                    done += read
                    val percent = if (total > 0) (done * 100 / total).toInt() else -1
                    if (percent != lastPercent) progress(percent).also { lastPercent = percent }
                }
            }
        }
        val actual = digest.digest().joinToString("") { "%02x".format(it) }
        if (release.sha256.isNotEmpty() && actual != release.sha256) {
            target.delete()
            throw SecurityException("The downloaded update is damaged")
        }
        return target
    }

    /** Whether Android lets this app hand an APK to the installer. */
    fun canInstall(context: Context) = context.packageManager.canRequestPackageInstalls()

    /** Opens Android's own installer. It asks the user and keeps all data of the app. */
    fun install(context: Context, apk: File) {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", apk)
        context.startActivity(
            Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    }

    /**
     * Saves a copy of the routine in Downloads, where it survives even an uninstall. Returns false
     * on Android 9 and older, which would need a storage permission for this.
     */
    fun saveToDownloads(context: Context, name: String, text: String): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
        val values =
            ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, name)
                put(MediaStore.Downloads.MIME_TYPE, "application/json")
                put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/Class-e Ja")
            }
        val resolver = context.contentResolver
        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return false
        resolver.openOutputStream(uri)?.use { it.write(text.toByteArray()) } ?: return false
        return true
    }

    private fun open(url: String): HttpURLConnection =
        (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000
            readTimeout = 30_000
            setRequestProperty("Accept", "application/vnd.github+json")
            setRequestProperty("User-Agent", "class-e-ja-app")
            if (responseCode !in 200..299) throw IllegalStateException("HTTP $responseCode")
        }

    private fun fetch(url: String) = open(url).inputStream
}
