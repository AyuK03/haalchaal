package app.haalchaal.ring

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat

/** A family alert on a family member's phone. Tapping it opens Today. */
object FamilyAlerts {
  private const val CHANNEL_ID = "family_alerts"

  private fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = context.getSystemService(NotificationManager::class.java)
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return
    nm.createNotificationChannel(
      NotificationChannel(CHANNEL_ID, "Family alerts", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "When your parent presses Help, misses calls or says something worrying"
        enableVibration(true)
      },
    )
  }

  fun show(context: Context, id: String, title: String, body: String, urgent: Boolean) {
    ensureChannel(context)
    val open = Intent(Intent.ACTION_VIEW, Uri.parse("haalchaal://family")).setPackage(context.packageName)
    context.packageManager.getLaunchIntentForPackage(context.packageName)?.component?.let { open.component = it }
    open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val tap = PendingIntent.getActivity(context, id.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val builder = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(CallNotifier.smallIcon(context))
      .setColor(CallNotifier.TERRACOTTA)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setPriority(if (urgent) NotificationCompat.PRIORITY_MAX else NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(tap)
    // On the lock screen only urgent alerts show their words; others say just enough to open the app.
    if (urgent) {
      builder.setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
    } else {
      builder.setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(
        NotificationCompat.Builder(context, CHANNEL_ID)
          .setSmallIcon(CallNotifier.smallIcon(context))
          .setColor(CallNotifier.TERRACOTTA)
          .setContentTitle("HaalChaal")
          .setContentText("A new alert about your parent")
          .build(),
      )
    }
    context.getSystemService(NotificationManager::class.java).notify(id.ifEmpty { title }.hashCode(), builder.build())
  }
}
