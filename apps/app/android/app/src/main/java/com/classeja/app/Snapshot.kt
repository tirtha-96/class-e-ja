package com.classeja.app

import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import org.json.JSONArray
import org.json.JSONObject

/**
 * The schedule as written by the web app. All text is already translated, and all times are local
 * times in [zone], so this stays correct when the phone changes timezone. A routine that follows
 * another timezone names it on each of its items.
 */
data class Snapshot(
    val zone: ZoneId,
    val channels: Map<String, String>,
    val reminders: List<Reminder>,
    val classes: List<ClassItem>,
    val labels: Map<String, String>,
) {
    data class Reminder(
        val channel: String,
        /** Same for everything about one class, so a newer reminder replaces the older one. */
        val group: String,
        val at: Long,
        /** After this moment the reminder is pointless and is dropped. */
        val until: Long,
        val title: String,
        val body: String,
        /** Better early than late. True before class; "has started" must never be early. */
        val mayBeEarly: Boolean = false,
    ) {
        val isAlarm
            get() = channel == ALARM

        fun timeWith(headStart: Long) = if (mayBeEarly) at - headStart else at
    }

    data class ClassItem(
        val start: Long,
        val end: Long,
        val title: String,
        /** The whole time, like "9:00 AM – 10:00". */
        val time: String,
        /** Only the start, like "9:00 AM". */
        val from: String,
        val day: String,
        val room: String,
        val teacher: String = "",
    )

    /**
     * Reminders that came due after [since] and still matter. [headStart] is used when Android may
     * hold reminders back, so that they come a little early instead of too late.
     */
    fun due(since: Long, now: Long, headStart: Long = 0): List<Reminder> =
        reminders.filter { it.timeWith(headStart) in (since + 1)..now && it.until > now }

    /** How many reminders came due in this period more than [tolerance] before [now]. */
    fun late(since: Long, now: Long, tolerance: Long): Int =
        reminders.count { it.timeWith(0) in (since + 1)..(now - tolerance) }

    /** The next [count] moments at which reminders are due. */
    fun wakeUps(now: Long, count: Int, headStart: Long = 0): List<Long> =
        reminders.map { it.timeWith(headStart) }.filter { it > now }.distinct().sorted().take(count)

    fun runningClass(now: Long): ClassItem? = classes.firstOrNull { now in it.start until it.end }

    /** The first class that has not started yet. */
    fun nextClass(now: Long): ClassItem? = classes.firstOrNull { it.start > now }

    fun isToday(item: ClassItem, now: Long): Boolean = dayOf(item.start) == dayOf(now)

    /** When the widget content changes next: a class starts or ends, or the day is over. */
    fun nextBoundary(now: Long): Long {
        val edges = classes.flatMap { listOf(it.start, it.end) }.filter { it > now }
        val midnight = dayOf(now).plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
        return (edges + midnight).min()
    }

    private fun dayOf(millis: Long): LocalDate =
        Instant.ofEpochMilli(millis).atZone(zone).toLocalDate()

    companion object {
        const val CLASSES = "classes"
        const val ALARM = "alarm"
        const val EXAM = "exam"

        /** Names used up to version 1.0.2. Their schedule stays valid until the app is opened. */
        private val OLD_CHANNELS = mapOf("class" to CLASSES, "firstClass" to ALARM)

        private fun channelOf(name: String) = OLD_CHANNELS[name] ?: name

        fun parse(json: String, deviceZone: ZoneId = ZoneId.systemDefault()): Snapshot {
            val root = JSONObject(json)
            val zoneNamed = { name: String ->
                if (name == "device") deviceZone else ZoneId.of(name)
            }
            val zone = zoneNamed(root.getString("zone"))
            val millis = { item: JSONObject, key: String ->
                val own = item.optString("zone")
                LocalDateTime.parse(item.getString(key))
                    .atZone(if (own.isEmpty()) zone else zoneNamed(own))
                    .toInstant()
                    .toEpochMilli()
            }
            return Snapshot(
                zone = zone,
                channels = root.getJSONObject("channels").strings().mapKeys { channelOf(it.key) },
                reminders =
                    root.getJSONArray("reminders").objects().map {
                        Reminder(
                            channel = channelOf(it.optString("channel", it.optString("kind"))),
                            group = it.optString("group", it.getString("at")),
                            at = millis(it, "at"),
                            until = millis(it, "until"),
                            title = it.getString("title"),
                            body = it.getString("body"),
                            mayBeEarly = it.optBoolean("mayBeEarly"),
                        )
                    },
                classes =
                    root.getJSONArray("classes").objects().map {
                        ClassItem(
                            start = millis(it, "start"),
                            end = millis(it, "end"),
                            title = it.getString("title"),
                            time = it.getString("time"),
                            from = it.optString("from"),
                            day = it.getString("day"),
                            room = it.getString("room"),
                            teacher = it.optString("teacher"),
                        )
                    }.sortedBy { it.start },
                labels = root.getJSONObject("labels").strings(),
            )
        }

        private fun JSONArray.objects() = (0 until length()).map { getJSONObject(it) }

        private fun JSONObject.strings() = keys().asSequence().associateWith { getString(it) }
    }
}
