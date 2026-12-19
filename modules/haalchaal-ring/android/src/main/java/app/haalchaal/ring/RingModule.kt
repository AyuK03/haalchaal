package app.haalchaal.ring

import android.app.NotificationManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class RingModule : Module() {
  private val context
    get() = requireNotNull(appContext.reactContext) { "React context is not ready" }

  override fun definition() = ModuleDefinition {
    Name("HaalchaalRing")

    /** Replaces the daily call times ("HH:mm"); returns the next ring time for each, in ms. */
    Function("setDailyTimes") { times: List<String> ->
      require(times.all { Regex("^([01]\\d|2[0-3]):[0-5]\\d$").matches(it) }) { "Times must be HH:mm" }
      RingScheduler.setDailyTimes(context, times.distinct())
    }

    Function("getDailyTimes") { RingStore.getTimes(context) }

    /**
     * Re-arms every daily call. Called whenever the app opens: on OxygenOS and
     * similar, swiping the app away acts like Force stop and cancels its alarms.
     */
    Function("rearm") { RingScheduler.rescheduleAll(context) }

    /** When the current daily times were set (ms); 0 if never. */
    Function("getSince") { RingStore.getSince(context) }

    /** A one-off ring after `delaySeconds`, to try the call screen. */
    Function("scheduleTest") { delaySeconds: Int ->
      RingScheduler.scheduleTest(context, delaySeconds.coerceIn(10, 3_600))
    }

    /** The ring log as a JSON string (array of entries). */
    Function("getLog") { RingStore.readLog(context).toString() }

    Function("clearLog") { RingStore.clearLog(context) }

    /** The parent answered or declined from inside the app. */
    Function("markOutcome") { slot: String, outcome: String ->
      CallNotifier.dismiss(context)
      RingStore.markOutcome(context, slot, outcome, System.currentTimeMillis())
    }

    /** Back to normal lock-screen behaviour once the call screen closes. */
    Function("releaseLockScreen") {
      (appContext.currentActivity ?: RingActivityListener.lastActivity?.get())?.let {
        RingActivityListener.showOverLockScreen(it, false)
      }
    }

    Function("getStatus") {
      val power = context.getSystemService(PowerManager::class.java)
      mapOf(
        "exactAlarms" to RingScheduler.canScheduleExact(context),
        "fullScreen" to CallNotifier.canUseFullScreen(context),
        "notificationsOn" to context.getSystemService(NotificationManager::class.java).areNotificationsEnabled(),
        "batteryUnrestricted" to power.isIgnoringBatteryOptimizations(context.packageName),
        "sdk" to Build.VERSION.SDK_INT,
        "manufacturer" to Build.MANUFACTURER,
        "model" to Build.MODEL,
      )
    }

    Function("openExactAlarmSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        open(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${context.packageName}")))
      } else {
        openAppDetails()
      }
    }

    Function("openFullScreenSettings") {
      if (Build.VERSION.SDK_INT >= 34) {
        open(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${context.packageName}")))
      } else {
        openAppDetails()
      }
    }

    Function("requestBatteryUnrestricted") {
      try {
        open(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}")))
      } catch (e: Exception) {
        open(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
      }
    }

    Function("openNotificationSettings") {
      open(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName))
    }

    Function("openAppSettings") { openAppDetails() }
  }

  private fun openAppDetails() {
    open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))
  }

  private fun open(intent: Intent) {
    val activity = appContext.currentActivity
    if (activity != null) {
      activity.startActivity(intent)
    } else {
      context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }
}
