package com.classeja.app

import java.time.LocalDateTime
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SnapshotTest {
    private val dhaka = ZoneId.of("Asia/Dhaka")

    private fun at(time: String, zone: ZoneId = dhaka) =
        LocalDateTime.parse(time).atZone(zone).toInstant().toEpochMilli()

    private fun reminder(kind: String, time: String, until: String) =
        """{"kind":"$kind","at":"$time","until":"$until","title":"$kind $time","body":""}"""

    private fun lesson(title: String, start: String, end: String) =
        """{"title":"$title","start":"$start","end":"$end","time":"","day":"","room":"","color":"#4F46E5"}"""

    private fun json(zone: String = "Asia/Dhaka") =
        """{
          "zone": "$zone",
          "channels": {"class": "Classes"},
          "labels": {"next": "Next"},
          "reminders": [
            ${reminder("firstClass", "2026-12-20T08:00", "2026-12-20T09:00")},
            ${reminder("class", "2026-12-20T08:50", "2026-12-20T10:00")},
            ${reminder("firstClass", "2026-12-20T08:50", "2026-12-20T09:00")},
            ${reminder("class", "2026-12-21T08:50", "2026-12-21T10:00")}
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
        assertEquals(listOf("class", "firstClass"), due.map { it.kind })
    }

    @Test
    fun neverRepeatsAReminder() {
        val now = at("2026-12-20T08:50")
        assertEquals(emptyList<Any>(), snapshot.due(now, now + 1000))
    }

    @Test
    fun dropsRemindersThatCameTooLate() {
        val due = snapshot.due(at("2026-12-20T07:00"), at("2026-12-20T09:30"))
        assertEquals(listOf("class 2026-12-20T08:50"), due.map { it.title })
    }

    @Test
    fun wakesOncePerMomentAndMarksFirstClassAlarms() {
        assertEquals(
            listOf(
                at("2026-12-20T08:00") to true,
                at("2026-12-20T08:50") to true,
                at("2026-12-21T08:50") to false,
            ),
            snapshot.wakeUps(at("2026-12-20T07:00"), 10),
        )
        assertEquals(1, snapshot.wakeUps(at("2026-12-20T07:00"), 1).size)
    }

    @Test
    fun findsTheRunningOrNextClass() {
        assertEquals("Physics", snapshot.nextClass(at("2026-12-20T09:30"))?.title)
        assertEquals("Math", snapshot.nextClass(at("2026-12-20T10:00"))?.title)
        assertNull(snapshot.nextClass(at("2026-12-22T00:00")))
    }

    @Test
    fun listsOnlyToday() {
        assertEquals(
            listOf("Physics", "Math"),
            snapshot.classesToday(at("2026-12-20T23:59")).map { it.title },
        )
    }

    @Test
    fun widgetChangesAtClassEdgesAndMidnight() {
        assertEquals(at("2026-12-20T10:00"), snapshot.nextBoundary(at("2026-12-20T09:00")))
        assertEquals(at("2026-12-21T00:00"), snapshot.nextBoundary(at("2026-12-20T12:00")))
    }

    @Test
    fun followsThePhoneOnlyWhenAsked() {
        val tokyo = ZoneId.of("Asia/Tokyo")
        val start = { zone: String -> Snapshot.parse(json(zone), tokyo).classes.first().start }
        assertEquals(at("2026-12-20T09:00", tokyo), start("device"))
        assertEquals(at("2026-12-20T09:00"), start("Asia/Dhaka"))
    }
}
