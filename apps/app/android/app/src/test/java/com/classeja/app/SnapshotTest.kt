package com.classeja.app

import java.time.LocalDateTime
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SnapshotTest {
    private val dhaka = ZoneId.of("Asia/Dhaka")

    private fun at(time: String, zone: ZoneId = dhaka) =
        LocalDateTime.parse(time).atZone(zone).toInstant().toEpochMilli()

    private fun reminder(channel: String, time: String, until: String) =
        """{"channel":"$channel","group":"$until","at":"$time","until":"$until","title":"$channel $time","body":""}"""

    private fun lesson(title: String, start: String, end: String) =
        """{"title":"$title","start":"$start","end":"$end","time":"","from":"","day":"","room":""}"""

    private fun json(zone: String = "Asia/Dhaka") =
        """{
          "zone": "$zone",
          "channels": {"classes": "Classes"},
          "labels": {"next": "Next"},
          "reminders": [
            ${reminder("alarm", "2026-12-20T08:00", "2026-12-20T09:00")},
            ${reminder("classes", "2026-12-20T08:50", "2026-12-20T10:00")},
            ${reminder("alarm", "2026-12-20T08:50", "2026-12-20T09:00")},
            ${reminder("classes", "2026-12-21T08:50", "2026-12-21T10:00")}
          ],
          "classes": [
            ${lesson("Math", "2026-12-20T11:00", "2026-12-20T12:00")},
            ${lesson("Physics", "2026-12-20T09:00", "2026-12-20T10:00")},
            ${lesson("Monday", "2026-12-21T09:00", "2026-12-21T10:00")}
          ]
        }"""

    private val snapshot = Snapshot.parse(json())

    @Test
    fun showsEveryReminderDueSinceTheLastCheck() {
        val due = snapshot.due(at("2026-12-20T08:00"), at("2026-12-20T08:50"))
        assertEquals(listOf("classes", "alarm"), due.map { it.channel })
    }

    @Test
    fun neverRepeatsAReminder() {
        val now = at("2026-12-20T08:50")
        assertEquals(emptyList<Any>(), snapshot.due(now, now + 1000))
    }

    @Test
    fun dropsRemindersThatCameTooLate() {
        val due = snapshot.due(at("2026-12-20T07:00"), at("2026-12-20T09:30"))
        assertEquals(listOf("classes 2026-12-20T08:50"), due.map { it.title })
    }

    @Test
    fun wakesOncePerMoment() {
        assertEquals(
            listOf(
                at("2026-12-20T08:00"),
                at("2026-12-20T08:50"),
                at("2026-12-21T08:50"),
            ),
            snapshot.wakeUps(at("2026-12-20T07:00"), 10),
        )
        assertEquals(1, snapshot.wakeUps(at("2026-12-20T07:00"), 1).size)
    }

    /** Used when Android may hold alarms back for some minutes. */
    @Test
    fun aHeadStartOnlyMovesRemindersThatMayBeEarly() {
        val five = 5 * 60_000L
        val item = snapshot.reminders.first()
        val early = snapshot.copy(reminders = listOf(item.copy(mayBeEarly = true), item))
        val moments = early.wakeUps(at("2026-12-20T07:00"), 10, five)
        assertEquals(listOf(at("2026-12-20T07:55"), at("2026-12-20T08:00")), moments)
        assertEquals(1, early.due(at("2026-12-20T07:00"), at("2026-12-20T07:55"), five).size)
        assertEquals(0, early.due(at("2026-12-20T07:00"), at("2026-12-20T07:55")).size)
    }

    /** A phone that stopped the app shows reminders late, when the app opens again. */
    @Test
    fun countsRemindersThatCameLate() {
        val since = at("2026-12-20T07:00")
        val three = 3 * 60_000L
        assertEquals(0, snapshot.late(since, at("2026-12-20T08:02"), three))
        assertEquals(1, snapshot.late(since, at("2026-12-20T08:03"), three))
        assertEquals(4, snapshot.late(since, at("2026-12-21T12:00"), three))
    }

    @Test
    fun comparesVersions() {
        assertTrue(Updater.isNewer("1.10.0", "1.9.2"))
        assertTrue(Updater.isNewer("2.0", "1.99.99"))
        assertFalse(Updater.isNewer("1.1.0", "1.1.0"))
        assertFalse(Updater.isNewer("1.0.9", "1.1.0"))
    }

    @Test
    fun findsTheRunningAndTheNextClass() {
        assertNull(snapshot.runningClass(at("2026-12-20T08:59")))
        assertEquals("Physics", snapshot.runningClass(at("2026-12-20T09:00"))?.title)
        assertEquals("Math", snapshot.nextClass(at("2026-12-20T09:00"))?.title)
        assertNull(snapshot.runningClass(at("2026-12-20T10:00")))
        assertEquals("Monday", snapshot.nextClass(at("2026-12-20T11:00"))?.title)
        assertNull(snapshot.nextClass(at("2026-12-22T00:00")))
    }

    @Test
    fun knowsWhetherAClassIsToday() {
        val monday = snapshot.classes.last()
        assertFalse(snapshot.isToday(monday, at("2026-12-20T23:59")))
        assertTrue(snapshot.isToday(monday, at("2026-12-21T00:00")))
    }

    /** After an update, reminders continue before the app is opened for the first time. */
    @Test
    fun readsTheScheduleOfAnOlderVersion() {
        val old =
            Snapshot.parse(
                """{"zone":"Asia/Dhaka","channels":{"class":"Classes","firstClass":"Alarm"},
                    "labels":{},"classes":[],"reminders":[
                    {"kind":"firstClass","at":"2026-12-20T08:00","until":"2026-12-20T09:00","title":"","body":""},
                    {"kind":"class","at":"2026-12-20T08:50","until":"2026-12-20T10:00","title":"","body":""}]}"""
            )
        assertEquals(setOf("classes", "alarm"), old.channels.keys)
        assertEquals(listOf("alarm", "classes"), old.reminders.map { it.channel })
    }

    @Test
    fun widgetChangesAtClassEdgesAndMidnight() {
        assertEquals(at("2026-12-20T10:00"), snapshot.nextBoundary(at("2026-12-20T09:00")))
        assertEquals(at("2026-12-21T00:00"), snapshot.nextBoundary(at("2026-12-20T12:00")))
    }

    /** Two routines can follow different clocks. */
    @Test
    fun anItemCanHaveItsOwnTimezone() {
        val tokyo = ZoneId.of("Asia/Tokyo")
        val own = reminder("classes", "2026-12-20T08:50", "2026-12-20T09:00")
        val mixed =
            Snapshot.parse(
                json().replace("\"reminders\": [", "\"reminders\": [${own.dropLast(1)},\"zone\":\"device\"},"),
                tokyo,
            )
        assertEquals(at("2026-12-20T08:50", tokyo), mixed.reminders[0].at)
        assertEquals(at("2026-12-20T08:00"), mixed.reminders[1].at)
    }

    @Test
    fun followsThePhoneOnlyWhenAsked() {
        val tokyo = ZoneId.of("Asia/Tokyo")
        val start = { zone: String -> Snapshot.parse(json(zone), tokyo).classes.first().start }
        assertEquals(at("2026-12-20T09:00", tokyo), start("device"))
        assertEquals(at("2026-12-20T09:00"), start("Asia/Dhaka"))
    }
}
