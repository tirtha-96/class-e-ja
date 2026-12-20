package com.classeja.app

import android.content.Context
import android.os.SystemClock
import android.widget.RemoteViews
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.LocalContext
import androidx.glance.action.clickable
import androidx.glance.appwidget.AndroidRemoteViews
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.color.ColorProvider
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

object Widgets {
    /** Redraws every widget on the home screen. [done] runs when the work is finished. */
    fun refresh(context: Context, done: () -> Unit = {}) {
        val app = context.applicationContext
        CoroutineScope(Dispatchers.Default).launch {
            try {
                NextClassWidget().updateAll(app)
                TodayWidget().updateAll(app)
            } finally {
                done()
            }
        }
    }
}

// Same colors as the app, in light and dark.
private val card = ColorProvider(day = Color(0xFFFFFFFF), night = Color(0xFF1C1917))
private val ink = ColorProvider(day = Color(0xFF1C1917), night = Color(0xFFFAFAF9))
private val muted = ColorProvider(day = Color(0xFF57534E), night = Color(0xFFA8A29E))
private val accent = ColorProvider(Color(0xFF4F46E5))
private val onAccent = ColorProvider(Color.White)
private val onAccentSoft = ColorProvider(Color(0xFFE0E7FF))

private const val HOUR = 60 * 60_000L

private fun text(color: ColorProvider, size: Int, bold: Boolean = false) =
    TextStyle(
        color = color,
        fontSize = size.sp,
        fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal,
    )

private fun openApp(context: Context) =
    actionStartActivity(android.content.Intent(context, MainActivity::class.java))

/** Small widget: the running or next class with a live countdown. */
class NextClassWidget : GlanceAppWidget() {
    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val snapshot = Scheduler.load(context)
        val now = System.currentTimeMillis()
        provideContent { NextClass(snapshot, now) }
    }
}

@Composable
private fun NextClass(snapshot: Snapshot?, now: Long) {
    val context = LocalContext.current
    val next = snapshot?.nextClass(now)
    Column(
        modifier =
            GlanceModifier.fillMaxSize()
                .background(accent)
                .cornerRadius(20.dp)
                .padding(16.dp)
                .clickable(openApp(context)),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (snapshot == null || next == null) {
            Text(
                snapshot?.labels?.get("empty") ?: context.getString(R.string.app_name),
                style = text(onAccent, 16, bold = true),
            )
            return@Column
        }
        val running = next.start <= now
        val isToday = next in snapshot.classesToday(now)
        Text(
            snapshot.labels[if (running) "now" else "next"].orEmpty() +
                if (isToday) "" else " · ${next.day}",
            style = text(onAccentSoft, 12),
            maxLines = 1,
        )
        Text(next.title, style = text(onAccent, 18, bold = true), maxLines = 2)
        Text(
            listOf(next.time, next.room).filter { it.isNotEmpty() }.joinToString(" · "),
            style = text(onAccentSoft, 13),
            maxLines = 1,
        )
        val target = if (running) next.end else next.start
        if (target - now < 12 * HOUR) Countdown(context, target - now)
    }
}

/** Glance has no timer, but Android's own Chronometer counts down without waking the app. */
@Composable
private fun Countdown(context: Context, millis: Long) {
    val views = RemoteViews(context.packageName, R.layout.widget_countdown)
    views.setChronometer(R.id.countdown, SystemClock.elapsedRealtime() + millis, null, true)
    AndroidRemoteViews(views, GlanceModifier.fillMaxWidth())
}

/** Large widget: all of today's classes. */
class TodayWidget : GlanceAppWidget() {
    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val snapshot = Scheduler.load(context)
        val now = System.currentTimeMillis()
        provideContent { TodayList(snapshot, now) }
    }
}

@Composable
private fun TodayList(snapshot: Snapshot?, now: Long) {
    val context = LocalContext.current
    val open = openApp(context)
    val classes = snapshot?.classesToday(now).orEmpty()
    Column(
        modifier =
            GlanceModifier.fillMaxSize()
                .background(card)
                .cornerRadius(20.dp)
                .padding(16.dp)
                .clickable(open)
    ) {
        Text(
            snapshot?.labels?.get("today") ?: context.getString(R.string.app_name),
            style = text(ink, 16, bold = true),
            maxLines = 1,
        )
        Spacer(GlanceModifier.height(8.dp))
        if (classes.isEmpty()) {
            Text(snapshot?.labels?.get("free").orEmpty(), style = text(muted, 14))
        } else {
            LazyColumn(GlanceModifier.fillMaxWidth().defaultWeight()) {
                items(classes) { ClassRow(it, now, GlanceModifier.clickable(open)) }
            }
        }
    }
}

@Composable
private fun ClassRow(item: Snapshot.ClassItem, now: Long, modifier: GlanceModifier) {
    val done = item.end <= now
    val running = item.start <= now && !done
    Row(
        modifier = modifier.fillMaxWidth().padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val color = runCatching { Color(android.graphics.Color.parseColor(item.color)) }
        Box(
            GlanceModifier.width(5.dp)
                .height(34.dp)
                .cornerRadius(3.dp)
                .background(ColorProvider(color.getOrDefault(Color(0xFF4F46E5))))
        ) {}
        Spacer(GlanceModifier.width(10.dp))
        Column(GlanceModifier.defaultWeight()) {
            Text(
                item.title,
                style = text(if (done) muted else ink, 14, bold = running || !done),
                maxLines = 1,
            )
            Text(
                listOf(item.time, item.room).filter { it.isNotEmpty() }.joinToString(" · "),
                style = text(muted, 12),
                maxLines = 1,
            )
        }
    }
}

class NextClassWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = NextClassWidget()
}

class TodayWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = TodayWidget()
}
