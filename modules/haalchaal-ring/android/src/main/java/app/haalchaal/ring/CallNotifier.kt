package app.haalchaal.ring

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

/**
 * Shows the "Saathi is calling" notification. With the full-screen permission
 * it opens the call screen over the lock screen like a phone call; without it,
 * it still rings and appears as a heads-up notification.
 */
object CallNotifier {
  const val CHANNEL_ID = "saathi_call"
  const val NOTIFICATION_ID = 4_242
  const val EXTRA_FROM_RING = "haalchaal_ring"
  const val ACTION_DECLINE = "app.haalchaal.ring.DECLINE"
  private const val RING_SECONDS = 60L

  fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return // no channels before Android 8
    val nm = context.getSystemService(NotificationManager::class.java)
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(CHANNEL_ID, "साथी का कॉल · Saathi's call", NotificationManager.IMPORTANCE_HIGH).apply {
      description = "The daily call from Saathi"
      enableVibration(true)
      vibrationPattern = longArrayOf(0, 800, 600, 800, 600, 800)
      setSound(
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build(),
      )
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      setBypassDnd(false)
    }
    nm.createNotificationChannel(channel)
  }

  /** Opens the app on the call screen: haalchaal://call?slot=…&source=… */
  fun openAppIntent(context: Context, slot: String, source: String): PendingIntent {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?: Intent(Intent.ACTION_MAIN).setPackage(context.packageName)
    launch.data = Uri.parse("haalchaal://call?slot=${Uri.encode(slot)}&source=${Uri.encode(source)}")
    launch.putExtra(EXTRA_FROM_RING, true)
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(
      context,
      (slot + source).hashCode(),
      launch,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  /** The white diya silhouette added by the app's notification-icon plugin; the app icon if it is missing. */
  private fun smallIcon(context: Context): Int =
    context.resources.getIdentifier("ic_stat_saathi", "drawable", context.packageName).takeIf { it != 0 }
      ?: context.applicationInfo.icon

  private val TERRACOTTA = 0xFFA8431C.toInt()

  fun canUseFullScreen(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < 34) return true
    return context.getSystemService(NotificationManager::class.java).canUseFullScreenIntent()
  }

  fun show(context: Context, slot: String) {
    ensureChannel(context)
    val open = openAppIntent(context, slot, "notification")
    val decline = PendingIntent.getBroadcast(
      context,
      slot.hashCode(),
      Intent(context, RingReceiver::class.java).setAction(ACTION_DECLINE).putExtra(RingScheduler.EXTRA_SLOT, slot),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(smallIcon(context))
      .setColor(TERRACOTTA)
      .setContentTitle("साथी का फ़ोन")
      .setContentText("Saathi is calling · आपका रोज़ का हालचाल")
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(true)
      .setTimeoutAfter(RING_SECONDS * 1_000)
      .setContentIntent(open)
      .setFullScreenIntent(openAppIntent(context, slot, "full_screen"), true)
      .addAction(0, "बाद में · Later", decline)
      .addAction(0, "बात करें · Answer", open)
      .build()
    notification.flags = notification.flags or Notification.FLAG_INSISTENT // keep ringing until answered or timed out
    context.getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, notification)
  }

  fun dismiss(context: Context) {
    context.getSystemService(NotificationManager::class.java).cancel(NOTIFICATION_ID)
  }
}
