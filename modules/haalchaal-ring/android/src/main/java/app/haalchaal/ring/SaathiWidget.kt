package app.haalchaal.ring

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.view.View
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/**
 * The home-screen card: today's day and date, the time of day, the next call, and
 * one big button that opens a talk with Saathi. The parent never has to find the app.
 */
class SaathiWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { manager.updateAppWidget(it, views(context)) }
  }

  companion object {
    private val HI = Locale("hi", "IN")

    /** Redraws every placed card: after the call times change, a reboot, or the app opening. */
    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, SaathiWidget::class.java))
      if (ids.isNotEmpty()) manager.updateAppWidget(ids, views(context))
    }

    fun placed(context: Context) =
      AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, SaathiWidget::class.java)).isNotEmpty()

    /** Asks the launcher to place the card (one tap for the family); false where the launcher cannot. */
    fun pin(context: Context): Boolean {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
      val manager = context.getSystemService(AppWidgetManager::class.java) ?: return false
      if (!manager.isRequestPinAppWidgetSupported) return false
      return manager.requestPinAppWidget(ComponentName(context, SaathiWidget::class.java), null, null)
    }

    // The same parts of the day as the app (src/ui/time.ts).
    private fun partOfDay(hour: Int) = when (hour) {
      in 5..11 -> "सुबह"
      in 12..15 -> "दोपहर"
      in 16..19 -> "शाम"
      else -> "रात"
    }

    private fun spoken(hhmm: String): String {
      val (h, m) = hhmm.split(":").map { it.toInt() }
      val h12 = if (h % 12 == 0) 12 else h % 12
      return "${partOfDay(h)} $h12:${"%02d".format(m)} बजे"
    }

    private fun nextCall(context: Context, now: Calendar): String? {
      val times = RingStore.getTimes(context).sorted()
      if (times.isEmpty()) return null
      val clock = "%02d:%02d".format(now.get(Calendar.HOUR_OF_DAY), now.get(Calendar.MINUTE))
      val later = times.firstOrNull { it > clock }
      return "अगला कॉल: ${if (later == null) "कल " else ""}${spoken(later ?: times.first())}"
    }

    private fun views(context: Context): RemoteViews {
      val now = Calendar.getInstance()
      val v = RemoteViews(context.packageName, R.layout.saathi_widget)
      v.setTextViewText(R.id.widget_day, SimpleDateFormat("EEEE", HI).format(now.time))
      v.setTextViewText(R.id.widget_date, "${SimpleDateFormat("d MMMM", HI).format(now.time)} · ${partOfDay(now.get(Calendar.HOUR_OF_DAY))}")
      val next = nextCall(context, now)
      v.setViewVisibility(R.id.widget_next, if (next == null) View.GONE else View.VISIBLE)
      if (next != null) v.setTextViewText(R.id.widget_next, next)
      // The app's own route checks consent first, then starts the talk (src/app/saathi.tsx).
      val open = Intent(Intent.ACTION_VIEW, Uri.parse("haalchaal://saathi")).setPackage(context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      val tap = PendingIntent.getActivity(context, 7, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      v.setOnClickPendingIntent(R.id.widget_root, tap)
      v.setOnClickPendingIntent(R.id.widget_talk, tap)
      return v
    }
  }
}
