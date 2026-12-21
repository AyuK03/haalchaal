package app.haalchaal.ring

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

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
    // Skipped if the server's backup push already rang this slot.
    BackupRing.ringOnce(context, slot, time, intent.getLongExtra(RingScheduler.EXTRA_DUE_AT, 0L), "alarm")
    if (time != RingScheduler.TEST_TIME) RingScheduler.scheduleNext(context, time)
  }
}

/** Puts the alarms back after a reboot, an app update or a clock change. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    RingScheduler.rescheduleAll(context)
  }
}
