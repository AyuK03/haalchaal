package app.haalchaal.ring

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import org.json.JSONObject

/**
 * Fires at call time. Logs the ring first (the reliability test depends on
 * this record, whatever happens next), shows the call, then schedules the
 * same time tomorrow.
 */
class RingReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val slot = intent.getStringExtra(RingScheduler.EXTRA_SLOT) ?: return
    when (intent.action) {
      RingScheduler.ACTION_RING -> ring(context, intent, slot)
      MedicineReminder.ACTION_DUE ->
        MedicineReminder.onDue(context, slot, intent.getStringExtra(RingScheduler.EXTRA_TIME) ?: return, intent.getLongExtra(RingScheduler.EXTRA_DUE_AT, 0L))
      MedicineReminder.ACTION_AGAIN -> MedicineReminder.onAgain(context, slot, intent.getStringExtra(RingScheduler.EXTRA_TIME) ?: return)
      CallNotifier.ACTION_DECLINE -> {
        CallNotifier.dismiss(context)
        RingStore.markOutcome(context, slot, "declined", System.currentTimeMillis())
      }
    }
  }

  private fun ring(context: Context, intent: Intent, slot: String) {
    val time = intent.getStringExtra(RingScheduler.EXTRA_TIME) ?: RingScheduler.TEST_TIME
    val dueAt = intent.getLongExtra(RingScheduler.EXTRA_DUE_AT, 0L)
    val firedAt = System.currentTimeMillis()
    val power = context.getSystemService(PowerManager::class.java)

    RingStore.append(
      context,
      JSONObject()
        .put("slot", slot)
        .put("time", time)
        .put("source", "alarm")
        .put("dueAt", dueAt)
        .put("firedAt", firedAt)
        .put("exact", RingScheduler.canScheduleExact(context))
        .put("fullScreen", CallNotifier.canUseFullScreen(context))
        .put("notificationsOn", context.getSystemService(NotificationManager::class.java).areNotificationsEnabled())
        .put("batteryUnrestricted", power.isIgnoringBatteryOptimizations(context.packageName))
        .put("screenOn", power.isInteractive)
        .put("sdk", Build.VERSION.SDK_INT),
    )

    CallNotifier.show(context, slot)

    if (time != RingScheduler.TEST_TIME) RingScheduler.scheduleNext(context, time)
  }
}

/** Puts the alarms back after a reboot, an app update or a clock change. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    RingScheduler.rescheduleAll(context)
  }
}
