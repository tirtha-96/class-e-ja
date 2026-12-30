package com.classeja.app

import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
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
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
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
            } catch (error: Exception) {
                // A home screen that refuses the widget must not take the reminders down with it.
                Log.w("ClassEJa", "Widget not updated", error)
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
    override val sizeMode = SizeMode.Responsive(setOf(SMALL, MEDIUM, LARGE))

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val snapshot = Scheduler.load(context)
        val now = System.currentTimeMillis()
        provideContent { Content(snapshot, now) }
    }

    companion object {
        val SMALL = DpSize(120.dp, 50.dp)
        val MEDIUM = DpSize(120.dp, 110.dp)
        val LARGE = DpSize(120.dp, 160.dp)
    }
}

/** One fact with its icon, so time, room and teacher are found at a glance. */
@Composable
private fun Fact(icon: Int, text: String, bold: Boolean = false) {
    if (text.isEmpty()) return
    Row(
        modifier = GlanceModifier.padding(top = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Image(ImageProvider(icon), contentDescription = null, modifier = GlanceModifier.size(16.dp))
        Spacer(GlanceModifier.width(6.dp))
        Text(text, style = style(15, if (bold) bright else soft, bold), maxLines = 1)
    }
}

@Composable
private fun Content(snapshot: Snapshot?, now: Long) {
    val context = LocalContext.current
    val height = LocalSize.current.height
    val roomy = height >= NextClassWidget.MEDIUM.height
    val large = height >= NextClassWidget.LARGE.height
    val running = snapshot?.runningClass(now)
    val next = snapshot?.nextClass(now)
    val shown = running ?: next
    Column(
        modifier =
            GlanceModifier.fillMaxSize()
                // A drawable, because corners of a plain color are only round from Android 12.
                .background(ImageProvider(R.drawable.widget_background))
                .padding(horizontal = 18.dp, vertical = if (roomy) 14.dp else 8.dp)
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
            style = style(12, bright, bold = true),
            maxLines = 1,
            modifier =
                GlanceModifier.background(ImageProvider(R.drawable.widget_pill))
                    .padding(horizontal = 8.dp, vertical = 2.dp),
        )
        Text(
            shown.title,
            style = style(if (roomy) 22 else 17, bright, bold = true),
            maxLines = if (large) 2 else 1,
            modifier = GlanceModifier.padding(top = 4.dp),
        )
        if (!roomy) {
            Text(shown.time, style = style(14), maxLines = 1)
            return@Column
        }
        Fact(R.drawable.ic_widget_time, shown.time, bold = true)
        Fact(R.drawable.ic_widget_room, shown.room)
        if (large) Fact(R.drawable.ic_widget_teacher, shown.teacher)
        if (large && running != null && next != null && snapshot.isToday(next, now)) {
            Text(
                "${snapshot.labels["then"].orEmpty()} ${next.title}, ${next.from}",
                style = style(13, soft),
                maxLines = 1,
                modifier = GlanceModifier.padding(top = 8.dp),
            )
        }
    }
}

class NextClassWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = NextClassWidget()
}
