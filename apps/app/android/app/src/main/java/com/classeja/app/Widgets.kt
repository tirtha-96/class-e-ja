package com.classeja.app

import android.content.Context
import android.content.Intent
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

object Widgets {
    /** Redraws the widget on the home screen. [done] runs when the work is finished. */
    fun refresh(context: Context, done: () -> Unit = {}) {
        val app = context.applicationContext
        CoroutineScope(Dispatchers.Default).launch {
            try {
                NextClassWidget().updateAll(app)
            } finally {
                done()
            }
        }
    }
}

private val bright = ColorProvider(Color.White)
private val soft = ColorProvider(Color(0xFFE0E7FF))

private fun style(size: Int, color: ColorProvider = soft, bold: Boolean = false) =
    TextStyle(
        color = color,
        fontSize = size.sp,
        fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal,
    )

/** The class that is running. Between classes it shows the one that comes next. */
class NextClassWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Responsive(setOf(SMALL, MEDIUM))

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val snapshot = Scheduler.load(context)
        val now = System.currentTimeMillis()
        provideContent { Content(snapshot, now) }
    }

    companion object {
        val SMALL = DpSize(120.dp, 50.dp)
        val MEDIUM = DpSize(120.dp, 110.dp)
    }
}

@Composable
private fun Content(snapshot: Snapshot?, now: Long) {
    val context = LocalContext.current
    val roomy = LocalSize.current.height >= NextClassWidget.MEDIUM.height
    val running = snapshot?.runningClass(now)
    val next = snapshot?.nextClass(now)
    val shown = running ?: next
    Column(
        modifier =
            GlanceModifier.fillMaxSize()
                // A drawable, because corners of a plain color are only round from Android 12.
                .background(ImageProvider(R.drawable.widget_background))
                .padding(horizontal = 18.dp, vertical = if (roomy) 16.dp else 8.dp)
                .clickable(actionStartActivity(Intent(context, MainActivity::class.java))),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (snapshot == null || shown == null) {
            Text(
                snapshot?.labels?.get("empty") ?: context.getString(R.string.app_name),
                style = style(17, bright, bold = true),
            )
            return@Column
        }
        val label = snapshot.labels[if (running != null) "now" else "next"].orEmpty()
        Text(
            if (snapshot.isToday(shown, now)) label else "$label, ${shown.day}",
            style = style(13),
            maxLines = 1,
        )
        Text(
            shown.title,
            style = style(if (roomy) 22 else 17, bright, bold = true),
            maxLines = if (roomy) 2 else 1,
        )
        Text(shown.time, style = style(14), maxLines = 1)
        if (!roomy) return@Column
        if (shown.room.isNotEmpty()) Text(shown.room, style = style(14), maxLines = 1)
        if (running != null && next != null && snapshot.isToday(next, now)) {
            Spacer(GlanceModifier.height(8.dp))
            Text(
                "${snapshot.labels["then"].orEmpty()} ${next.title}, ${next.from}",
                style = style(13, bright),
                maxLines = 1,
            )
        }
    }
}

class NextClassWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = NextClassWidget()
}
