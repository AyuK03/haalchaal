package app.haalchaal.ring

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import expo.modules.kotlin.Promise

/**
 * Push messages from the notify function. Only data messages are sent, so this code
 * decides what to show even when the app is closed:
 *  - "alert": a family alert on a family member's phone;
 *  - "ring": the server's backup for the parent's daily call.
 */
class PushService : FirebaseMessagingService() {
  override fun onMessageReceived(message: RemoteMessage) {
    val d = message.data
    when (d["type"]) {
      "ring" -> BackupRing.onPush(applicationContext, d["slot"] ?: return, d["time"] ?: return)
      "alert" -> FamilyAlerts.show(applicationContext, d["id"].orEmpty(), d["title"] ?: "HaalChaal", d["body"].orEmpty(), d["urgent"] == "1")
    }
  }

  // shortcut: a new token reaches the server the next time the app opens (it reports on every wake);
  // until then pushes to the old one fail. Upgrade if tokens turn out to rotate often.
  override fun onNewToken(token: String) {}
}

object Push {
  /** Push works only in builds made with the project's google-services.json. */
  fun available(context: Context): Boolean =
    try {
      FirebaseApp.getApps(context).isNotEmpty()
    } catch (e: Throwable) {
      false
    }

  /** This phone's FCM token, or null without Firebase, Google Play services or a connection. */
  fun token(context: Context, promise: Promise) {
    if (!available(context)) return promise.resolve(null as String?)
    try {
      FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
        promise.resolve(if (task.isSuccessful) task.result else null)
      }
    } catch (e: Throwable) {
      promise.resolve(null as String?)
    }
  }
}
