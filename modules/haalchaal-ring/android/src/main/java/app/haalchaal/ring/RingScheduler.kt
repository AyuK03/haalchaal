package app.haalchaal.ring

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * Schedules each daily call with AlarmManager.setAlarmClock: the most reliable
 * alarm Android offers (exempt from Doze and app standby, shown in the status
 * bar). Each alarm reschedules the next day's when it fires, so one alarm per
 * call time is always pending.
 */
object RingScheduler {
  const val ACTION_RING = "app.haalchaal.ring.RING"
  const val EXTRA_TIME = "time"
  const val EXTRA_SLOT = "slot"
  const val EXTRA_DUE_AT = "dueAt"
  const val TEST_TIME = "test"
  private const val TEST_REQUEST_CODE = 9_999

  private val slotFormat = SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.US)

  fun slotOf(dueAt: Long): String = synchronized(slotFormat) { slotFormat.format(Date(dueAt)) }

  /** Next time `HH:mm` occurs after now (today if still ahead, else tomorrow). */
  fun nextOccurrence(time: String, now: Long = System.currentTimeMillis()): Long {
    val (h, m) = time.split(":").map { it.toInt() }
    val cal = Calendar.getInstance().apply {
      timeInMillis = now
      set(Calendar.HOUR_OF_DAY, h)
      set(Calendar.MINUTE, m)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }
    if (cal.timeInMillis <= now + 5_000) cal.add(Calendar.DAY_OF_YEAR, 1)
    return cal.timeInMillis
  }

  private fun requestCode(time: String): Int =
    if (time == TEST_TIME) TEST_REQUEST_CODE else time.replace(":", "").toInt()

  private fun ringIntent(context: Context, time: String, dueAt: Long): PendingIntent {
    val intent = Intent(context, RingReceiver::class.java)
      .setAction(ACTION_RING)
      .putExtra(EXTRA_TIME, time)
      .putExtra(EXTRA_SLOT, slotOf(dueAt))
      .putExtra(EXTRA_DUE_AT, dueAt)
    return PendingIntent.getBroadcast(
      context,
      requestCode(time),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  fun canScheduleExact(context: Context): Boolean {
    val am = context.getSystemService(AlarmManager::class.java)
    return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
  }

  /** Returns "alarm_clock" or "inexact" so the app can show which path is in use. */
  fun schedule(context: Context, time: String, dueAt: Long): String {
    val am = context.getSystemService(AlarmManager::class.java)
    val operation = ringIntent(context, time, dueAt)
    if (canScheduleExact(context)) {
      try {
        val show = CallNotifier.openAppIntent(context, slotOf(dueAt), "alarm_icon")
        am.setAlarmClock(AlarmManager.AlarmClockInfo(dueAt, show), operation)
        return "alarm_clock"
      } catch (e: SecurityException) {
        // Permission revoked between the check and the call: fall through.
      }
    }
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, dueAt, operation)
    return "inexact"
  }

  fun scheduleNext(context: Context, time: String): Long {
    val dueAt = nextOccurrence(time)
    schedule(context, time, dueAt)
    return dueAt
  }

  fun cancel(context: Context, time: String) {
    val am = context.getSystemService(AlarmManager::class.java)
    val intent = Intent(context, RingReceiver::class.java).setAction(ACTION_RING)
    val pending = PendingIntent.getBroadcast(
      context,
      requestCode(time),
      intent,
      PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
    )
    if (pending != null) {
      am.cancel(pending)
      pending.cancel()
    }
  }

  /** Replaces all daily alarms with the given times. */
  fun setDailyTimes(context: Context, times: List<String>): Map<String, Long> {
    RingStore.getTimes(context).forEach { cancel(context, it) }
    RingStore.setTimes(context, times)
    SaathiWidget.refresh(context) // the card shows the next call
    return times.associateWith { scheduleNext(context, it) }
  }

  /** After a reboot, an app update, or a clock change: the daily calls and the medicine reminders. */
  fun rescheduleAll(context: Context) {
    RingStore.getTimes(context).forEach { scheduleNext(context, it) }
    SaathiWidget.refresh(context) // a new day or a changed clock: redraw the date on the card
    MedicineReminder.rescheduleAll(context)
  }

  fun scheduleTest(context: Context, delaySeconds: Int): Long {
    val dueAt = System.currentTimeMillis() + delaySeconds * 1_000L
    schedule(context, TEST_TIME, dueAt)
    return dueAt
  }
}
