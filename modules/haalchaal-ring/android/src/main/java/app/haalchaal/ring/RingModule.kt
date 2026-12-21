package app.haalchaal.ring

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.telephony.SmsManager
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.atomic.AtomicBoolean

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

    /** Medicine reminders: time ("HH:mm") to the medicines due then; returns the next ring for each, in ms. */
    Function("setMedicineReminders") { reminders: Map<String, String> ->
      require(reminders.keys.all { Regex("^([01]\\d|2[0-3]):[0-5]\\d$").matches(it) }) { "Times must be HH:mm" }
      MedicineReminder.setReminders(context, reminders)
    }

    Function("getMedicineReminders") { RingStore.getMedicineReminders(context) }

    /** The medicine log as a JSON string (array of entries). */
    Function("getMedicineLog") { RingStore.readMedicineLog(context).toString() }

    Function("medicineTaken") { slot: String -> MedicineReminder.taken(context, slot) }

    /** Rings again in 10 minutes; returns "missed" once the snoozes are used up. */
    Function("medicineLater") { slot: String -> MedicineReminder.later(context, slot) }

    /** Stops the ringing while the reminder screen is open. */
    Function("quietMedicine") { MedicineReminder.dismiss(context) }

    /** Help: an SMS from the parent's own phone to each number; returns how many were sent. */
    Function("sendSms") { numbers: List<String>, text: String ->
      require(granted(Manifest.permission.SEND_SMS)) { "SMS permission not granted" }
      sendSms(numbers, text)
    }

    /** Help: rings the number straight away; false without the phone-call permission (use the dialer then). */
    Function("callNumber") { number: String ->
      if (!granted(Manifest.permission.CALL_PHONE)) return@Function false
      open(Intent(Intent.ACTION_CALL, Uri.parse("tel:${Uri.encode(number)}")))
      true
    }

    /** Help: where the phone is, within `timeoutMs`; null without permission or a fix. */
    AsyncFunction("getLocation") { timeoutMs: Int, promise: Promise -> locate(timeoutMs.toLong(), promise) }

    /** Push: whether this build has Firebase, and this phone's FCM token (null without it). */
    Function("pushAvailable") { Push.available(context) }
    AsyncFunction("getPushToken") { promise: Promise -> Push.token(context, promise) }

    /** Where am I?: the street, area and city for a location; null offline. */
    AsyncFunction("describePlace") { lat: Double, lng: Double, promise: Promise -> PlaceNamer.describe(context, lat, lng, promise) }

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

  private fun granted(permission: String) = ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

  @Suppress("DEPRECATION")
  @SuppressLint("MissingPermission") // checked by the caller
  private fun sendSms(numbers: List<String>, text: String): Int {
    val sms = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) context.getSystemService(SmsManager::class.java) else SmsManager.getDefault()
    val parts = sms.divideMessage(text)
    return numbers.count { number ->
      try {
        sms.sendMultipartTextMessage(number, null, parts, null, null)
        true
      } catch (e: Exception) {
        false
      }
    }
  }

  @SuppressLint("MissingPermission") // checked first
  private fun locate(timeoutMs: Long, promise: Promise) {
    if (!granted(Manifest.permission.ACCESS_FINE_LOCATION) && !granted(Manifest.permission.ACCESS_COARSE_LOCATION)) return promise.resolve(null as Any?)
    val lm = context.getSystemService(LocationManager::class.java)
    val done = AtomicBoolean(false)
    fun finish(loc: Location?) {
      if (done.compareAndSet(false, true)) {
        promise.resolve(loc?.let { mapOf("lat" to it.latitude, "lng" to it.longitude, "accuracy" to it.accuracy.toDouble()) })
      }
    }
    val last = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER)
      .mapNotNull { p -> try { lm.getLastKnownLocation(p) } catch (e: Exception) { null } }
      .maxByOrNull { it.time }
    val age = last?.let { System.currentTimeMillis() - it.time } ?: Long.MAX_VALUE
    if (age < 2 * 60_000L) return finish(last)
    // A fix older than half an hour could send the family to the wrong place.
    val fallback = last?.takeIf { age < 30 * 60_000L }
    Handler(Looper.getMainLooper()).postDelayed({ finish(fallback) }, timeoutMs)
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    val provider = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER).firstOrNull { lm.isProviderEnabled(it) } ?: return
    try {
      lm.getCurrentLocation(provider, null, context.mainExecutor) { finish(it ?: fallback) }
    } catch (e: Exception) {
      finish(fallback)
    }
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
