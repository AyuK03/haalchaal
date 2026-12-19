package app.haalchaal.ring

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Daily call times and the ring log, kept in SharedPreferences so the alarm
 * receiver can read and write them while the app is not running.
 */
object RingStore {
  private const val PREFS = "haalchaal_ring"
  private const val KEY_TIMES = "times"
  private const val KEY_LOG = "log"
  private const val KEY_SINCE = "since"
  private const val MAX_LOG = 300

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun getTimes(context: Context): List<String> {
    val raw = prefs(context).getString(KEY_TIMES, null) ?: return emptyList()
    val arr = JSONArray(raw)
    return (0 until arr.length()).map { arr.getString(it) }
  }

  fun setTimes(context: Context, times: List<String>) {
    prefs(context).edit()
      .putString(KEY_TIMES, JSONArray(times).toString())
      .putLong(KEY_SINCE, System.currentTimeMillis()) // the reliability test counts from here
      .apply()
  }

  fun getSince(context: Context): Long = prefs(context).getLong(KEY_SINCE, 0L)

  /** One entry per ring: when it was due, when it fired, and what the parent did. */
  @Synchronized
  fun append(context: Context, entry: JSONObject) {
    val log = readLog(context)
    log.put(entry)
    val trimmed = JSONArray()
    val start = maxOf(0, log.length() - MAX_LOG)
    for (i in start until log.length()) trimmed.put(log.get(i))
    prefs(context).edit().putString(KEY_LOG, trimmed.toString()).commit()
  }

  @Synchronized
  fun markOutcome(context: Context, slot: String, outcome: String, at: Long) {
    val log = readLog(context)
    for (i in log.length() - 1 downTo 0) {
      val e = log.getJSONObject(i)
      if (e.optString("slot") == slot && !e.has("outcome")) {
        e.put("outcome", outcome)
        e.put("outcomeAt", at)
        break
      }
    }
    prefs(context).edit().putString(KEY_LOG, log.toString()).commit()
  }

  fun readLog(context: Context): JSONArray = JSONArray(prefs(context).getString(KEY_LOG, "[]"))

  fun clearLog(context: Context) {
    prefs(context).edit().putString(KEY_LOG, "[]").apply()
  }
}
