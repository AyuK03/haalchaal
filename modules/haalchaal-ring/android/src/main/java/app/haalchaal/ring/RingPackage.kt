package app.haalchaal.ring

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.lang.ref.WeakReference

class RingPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context?): List<ReactActivityLifecycleListener> =
    listOf(RingActivityListener())
}

/**
 * Only when the app is opened by a ring does it show over the lock screen and
 * wake the display, like an incoming phone call. Opened any other way, the
 * lock screen stays in charge.
 */
class RingActivityListener : ReactActivityLifecycleListener {
  override fun onCreate(activity: Activity?, savedInstanceState: Bundle?) {
    if (activity == null) return
    lastActivity = WeakReference(activity)
    if (activity.intent?.getBooleanExtra(CallNotifier.EXTRA_FROM_RING, false) == true) showOverLockScreen(activity, true)
  }

  override fun onResume(activity: Activity?) {
    if (activity != null) lastActivity = WeakReference(activity)
  }

  override fun onNewIntent(intent: Intent?): Boolean {
    if (intent?.getBooleanExtra(CallNotifier.EXTRA_FROM_RING, false) == true) {
      lastActivity?.get()?.let { showOverLockScreen(it, true) }
    }
    return false // let expo-linking handle the haalchaal://call URL as usual
  }

  companion object {
    var lastActivity: WeakReference<Activity>? = null

    fun showOverLockScreen(activity: Activity, on: Boolean) {
      activity.runOnUiThread {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
          activity.setShowWhenLocked(on)
          activity.setTurnScreenOn(on)
        } else {
          @Suppress("DEPRECATION")
          val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
          if (on) activity.window.addFlags(flags) else activity.window.clearFlags(flags)
        }
      }
    }
  }
}
