package app.haalchaal.ring

import android.app.NotificationManager
import android.content.Context
import android.os.Build
import android.os.PowerManager
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Locale

/**
 * One ring per call slot, whichever path gets there first: the phone's own alarm or
 * the server's backup push (for phones whose maker kills the app's alarms).
 */
object BackupRing {
  private const val LATE_MS = 15 * 60_000L

  /** Logs the ring and shows the call, unless this slot has already rung. True if it rang now. */
  fun ringOnce(context: Context, slot: String, time: String, dueAt: Long, source: String): Boolean {
    val power = context.getSystemService(PowerManager::class.java)
    // Same lock as RingStore's writes, so the alarm and the push cannot both pass the check.
    synchronized(RingStore) {
      val log = RingStore.readLog(context)
      // A test ring may be tried twice in one minute; only daily calls are kept to one ring.
      if (time != RingScheduler.TEST_TIME) {
        for (i in log.length() - 1 downTo maxOf(0, log.length() - 20)) {
          if (log.getJSONObject(i).optString("slot") == slot) return false
        }
      }
      RingStore.append(
        context,
        JSONObject()
          .put("slot", slot)
          .put("time", time)
          .put("source", source)
          .put("dueAt", dueAt)
          .put("firedAt", System.currentTimeMillis())
          .put("exact", RingScheduler.canScheduleExact(context))
          .put("fullScreen", CallNotifier.canUseFullScreen(context))
          .put("notificationsOn", context.getSystemService(NotificationManager::class.java).areNotificationsEnabled())
          .put("batteryUnrestricted", power.isIgnoringBatteryOptimizations(context.packageName))
          .put("screenOn", power.isInteractive)
          .put("sdk", Build.VERSION.SDK_INT),
      )
    }
    CallNotifier.show(context, slot)
    return true
  }

  /** The server's backup ring: only for a time still armed here, and not long after it. */
  fun onPush(context: Context, slot: String, time: String) {
    if (time !in RingStore.getTimes(context)) return
    val dueAt = try {
      SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.US).parse(slot)?.time ?: return
    } catch (e: Exception) {
      return
    }
    if (System.currentTimeMillis() - dueAt !in 0..LATE_MS) return
    // The alarm missed this slot, so the phone's alarms were likely killed: put them back.
    if (ringOnce(context, slot, time, dueAt, "push")) RingScheduler.rescheduleAll(context)
  }
}
