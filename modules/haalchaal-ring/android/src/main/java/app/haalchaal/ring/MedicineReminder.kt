package app.haalchaal.ring

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import org.json.JSONObject

/**
 * Medicine reminders: one exact alarm per time the family set, each listing the
 * medicines due then. Unanswered or put off with "Later", it rings again every
 * 10 minutes, up to 3 more times; after that the dose counts as missed.
 */
object MedicineReminder {
  const val ACTION_DUE = "app.haalchaal.ring.MEDICINE"
  const val ACTION_AGAIN = "app.haalchaal.ring.MEDICINE_AGAIN"
  private const val CHANNEL_ID = "medicine_v1"
  private const val NOTIFICATION_ID = 4_343
  private const val AGAIN_MS = 10 * 60_000L
  private const val MAX_RINGS = 4 // the first ring and 3 snoozes
  private const val RING_SECONDS = 60L

  // Request codes apart from the daily calls' (HHmm).
  private fun dueCode(time: String) = 100_000 + time.replace(":", "").toInt()
  private fun againCode(slot: String) = 200_000 + slot.takeLast(5).replace(":", "").toInt()

  private fun alarm(context: Context, action: String, code: Int, slot: String, time: String, dueAt: Long): PendingIntent =
    PendingIntent.getBroadcast(
      context,
      code,
      Intent(context, RingReceiver::class.java)
        .setAction(action)
        .putExtra(RingScheduler.EXTRA_SLOT, slot)
        .putExtra(RingScheduler.EXTRA_TIME, time)
        .putExtra(RingScheduler.EXTRA_DUE_AT, dueAt),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

  private fun set(context: Context, operation: PendingIntent, dueAt: Long, slot: String, time: String) {
    val am = context.getSystemService(AlarmManager::class.java)
    if (RingScheduler.canScheduleExact(context)) {
      try {
        am.setAlarmClock(AlarmManager.AlarmClockInfo(dueAt, openIntent(context, slot, time, "alarm_icon")), operation)
        return
      } catch (e: SecurityException) {
        // Permission revoked between the check and the call: fall through.
      }
    }
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, dueAt, operation)
  }

  private fun cancel(context: Context, action: String, code: Int) {
    val pending = PendingIntent.getBroadcast(
      context,
      code,
      Intent(context, RingReceiver::class.java).setAction(action),
      PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
    ) ?: return
    context.getSystemService(AlarmManager::class.java).cancel(pending)
    pending.cancel()
  }

  fun scheduleNext(context: Context, time: String): Long {
    val dueAt = RingScheduler.nextOccurrence(time)
    val slot = RingScheduler.slotOf(dueAt)
    set(context, alarm(context, ACTION_DUE, dueCode(time), slot, time, dueAt), dueAt, slot, time)
    return dueAt
  }

  /** Replaces all reminders: time ("HH:mm") to the medicines due then, one per line. */
  fun setReminders(context: Context, reminders: Map<String, String>): Map<String, Long> {
    RingStore.getMedicineReminders(context).keys.forEach { cancel(context, ACTION_DUE, dueCode(it)) }
    RingStore.setMedicineReminders(context, reminders)
    return reminders.keys.associateWith { scheduleNext(context, it) }
  }

  fun rescheduleAll(context: Context) {
    RingStore.getMedicineReminders(context).keys.forEach { scheduleNext(context, it) }
  }

  /** The daily alarm: ring now, and again in 10 minutes unless it is answered. */
  fun onDue(context: Context, slot: String, time: String, dueAt: Long) {
    val label = RingStore.getMedicineReminders(context)[time] ?: ""
    RingStore.appendMedicine(
      context,
      JSONObject().put("slot", slot).put("time", time).put("label", label).put("dueAt", dueAt).put("firedAt", System.currentTimeMillis()).put("rings", 1).put("laters", 0),
    )
    show(context, slot, time, label)
    set(context, alarm(context, ACTION_AGAIN, againCode(slot), slot, time, 0L), System.currentTimeMillis() + AGAIN_MS, slot, time)
    scheduleNext(context, time)
  }

  /** 10 minutes on: ring again, or after the last ring, count the dose as missed. */
  fun onAgain(context: Context, slot: String, time: String) {
    val entry = RingStore.findMedicine(context, slot) ?: return
    if (entry.has("outcome")) return
    if (entry.optInt("rings") >= MAX_RINGS) {
      dismiss(context)
      RingStore.updateMedicine(context, slot) { it.put("outcome", "missed").put("outcomeAt", System.currentTimeMillis()) }
      return
    }
    RingStore.updateMedicine(context, slot) { it.put("rings", it.optInt("rings") + 1) }
    show(context, slot, time, entry.optString("label"))
    set(context, alarm(context, ACTION_AGAIN, againCode(slot), slot, time, 0L), System.currentTimeMillis() + AGAIN_MS, slot, time)
  }

  fun taken(context: Context, slot: String) {
    dismiss(context)
    cancel(context, ACTION_AGAIN, againCode(slot))
    RingStore.updateMedicine(context, slot) { it.put("outcome", "taken").put("outcomeAt", System.currentTimeMillis()) }
  }

  /** "Later": quiet now, ring again in 10 minutes. "missed" once the snoozes are used up. */
  fun later(context: Context, slot: String): String {
    dismiss(context)
    val entry = RingStore.findMedicine(context, slot) ?: return "later"
    if (entry.has("outcome")) return entry.optString("outcome")
    if (entry.optInt("rings") >= MAX_RINGS) {
      cancel(context, ACTION_AGAIN, againCode(slot))
      RingStore.updateMedicine(context, slot) { it.put("outcome", "missed").put("outcomeAt", System.currentTimeMillis()) }
      return "missed"
    }
    val time = entry.optString("time")
    RingStore.updateMedicine(context, slot) { it.put("laters", it.optInt("laters") + 1) }
    set(context, alarm(context, ACTION_AGAIN, againCode(slot), slot, time, 0L), System.currentTimeMillis() + AGAIN_MS, slot, time)
    return "later"
  }

  private fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = context.getSystemService(NotificationManager::class.java)
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(CHANNEL_ID, "दवा की याद · Medicine reminders", NotificationManager.IMPORTANCE_HIGH).apply {
      description = "Rings when it is time for a medicine the family set"
      enableVibration(true)
      vibrationPattern = longArrayOf(0, 400, 400, 400)
      // The phone's own gentle notification tone, on the alarm volume so silent mode does not hide it.
      setSound(
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(),
      )
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    nm.createNotificationChannel(channel)
  }

  /** Opens the app on the medicine screen: haalchaal://medicine?slot=…&time=… */
  private fun openIntent(context: Context, slot: String, time: String, source: String): PendingIntent =
    CallNotifier.openApp(
      context,
      Uri.parse("haalchaal://medicine?slot=${Uri.encode(slot)}&time=${Uri.encode(time)}&source=${Uri.encode(source)}"),
      ("medicine$slot$source").hashCode(),
    )

  private fun show(context: Context, slot: String, time: String, label: String) {
    ensureChannel(context)
    val open = openIntent(context, slot, time, "notification")
    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(CallNotifier.smallIcon(context))
      .setColor(CallNotifier.TERRACOTTA)
      .setContentTitle("दवा का समय · Medicine time")
      .setContentText(label.replace("\n", " · ").ifEmpty { "दबाकर देखें · Tap to see" })
      .setStyle(NotificationCompat.BigTextStyle().bigText(label.ifEmpty { "दबाकर देखें · Tap to see" }))
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(true)
      .setTimeoutAfter(RING_SECONDS * 1_000)
      .setContentIntent(open)
      .setFullScreenIntent(openIntent(context, slot, time, "full_screen"), true)
      .build()
    notification.flags = notification.flags or Notification.FLAG_INSISTENT
    context.getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, notification)
  }

  /** Stops the ringing (the reminder screen is open, or it was answered). */
  fun dismiss(context: Context) {
    context.getSystemService(NotificationManager::class.java).cancel(NOTIFICATION_ID)
  }
}
