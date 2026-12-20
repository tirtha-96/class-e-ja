package com.classeja.app

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import org.json.JSONArray
import org.json.JSONObject

/**
 * The schedule as written by the web app. All text is already translated, and all times are local
 * times in [zone], so this stays correct when the phone changes timezone.
 */
data class Snapshot(
    val zone: ZoneId,
    val channels: Map<String, String>,
    val reminders: List<Reminder>,
    val classes: List<ClassItem>,
    val labels: Map<String, String>,
) {
    data class Reminder(
        val kind: String,
        val at: Long,
        /** After this moment the reminder is pointless and is dropped. */
        val until: Long,
        val title: String,
        val body: String,
    )

    data class ClassItem(
        val start: Long,
        val end: Long,
        val title: String,
        val time: String,
        val day: String,
        val room: String,
        val color: String,
    )

    /** Reminders that came due after [since] and still matter. */
    fun due(since: Long, now: Long): List<Reminder> =
        reminders.filter { it.at in (since + 1)..now && it.until > now }

    /** The next [count] moments at which reminders are due, each with its most important kind. */
    fun wakeUps(now: Long, count: Int): List<Pair<Long, Boolean>> =
        reminders
            .filter { it.at > now }
            .groupBy { it.at }
            .toSortedMap()
            .map { (at, group) -> at to group.any { it.kind == FIRST_CLASS } }
            .take(count)

    /** The class to show now: the running one, or else the next one. */
    fun nextClass(now: Long): ClassItem? = classes.firstOrNull { it.end > now }

    fun classesToday(now: Long): List<ClassItem> {
        val today = java.time.Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
        val range = startOf(today)..<startOf(today.plusDays(1))
        return classes.filter { it.start in range }
    }

    /** When the widget content changes next: a class starts or ends, or the day is over. */
    fun nextBoundary(now: Long): Long {
        val today = java.time.Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
        val edges = classes.flatMap { listOf(it.start, it.end) }.filter { it > now }
        return (edges + startOf(today.plusDays(1))).min()
    }

    private fun startOf(day: LocalDate) = day.atStartOfDay(zone).toInstant().toEpochMilli()

    companion object {
        const val FIRST_CLASS = "firstClass"

        fun parse(json: String, deviceZone: ZoneId = ZoneId.systemDefault()): Snapshot {
            val root = JSONObject(json)
            val name = root.getString("zone")
            val zone = if (name == "device") deviceZone else ZoneId.of(name)
            val millis = { text: String ->
                LocalDateTime.parse(text).atZone(zone).toInstant().toEpochMilli()
            }
            return Snapshot(
                zone = zone,
                channels = root.getJSONObject("channels").strings(),
                reminders =
                    root.getJSONArray("reminders").objects().map {
                        Reminder(
                            kind = it.getString("kind"),
                            at = millis(it.getString("at")),
                            until = millis(it.getString("until")),
                            title = it.getString("title"),
                            body = it.getString("body"),
                        )
                    },
                classes =
                    root.getJSONArray("classes").objects().map {
                        ClassItem(
                            start = millis(it.getString("start")),
                            end = millis(it.getString("end")),
                            title = it.getString("title"),
                            time = it.getString("time"),
                            day = it.getString("day"),
                            room = it.getString("room"),
                            color = it.getString("color"),
                        )
                    }.sortedBy { it.start },
                labels = root.getJSONObject("labels").strings(),
            )
        }

        private fun JSONArray.objects() = (0 until length()).map { getJSONObject(it) }

        private fun JSONObject.strings() = keys().asSequence().associateWith { getString(it) }
    }
}
