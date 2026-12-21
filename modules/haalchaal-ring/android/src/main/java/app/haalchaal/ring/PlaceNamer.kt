package app.haalchaal.ring

import android.content.Context
import android.location.Address
import android.location.Geocoder
import android.os.Build
import expo.modules.kotlin.Promise
import java.util.Locale

/**
 * "Where am I?": the street, area and city for a location, from Android's own
 * geocoder (free, no key). Hindi names where the map has them. Resolves null
 * offline or on a phone without a geocoder; the app then speaks distance only.
 */
object PlaceNamer {
  fun describe(context: Context, lat: Double, lng: Double, promise: Promise) {
    if (!Geocoder.isPresent()) return promise.resolve(null as Any?)
    val geocoder = Geocoder(context, Locale.forLanguageTag("hi-IN"))
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        geocoder.getFromLocation(lat, lng, 1, object : Geocoder.GeocodeListener {
          override fun onGeocode(addresses: MutableList<Address>) = promise.resolve(addresses.firstOrNull()?.let(::toMap))
          override fun onError(errorMessage: String?) = promise.resolve(null as Any?)
        })
      } else {
        // The old call blocks on the network: never on the main thread.
        Thread {
          @Suppress("DEPRECATION")
          val found = try { geocoder.getFromLocation(lat, lng, 1)?.firstOrNull() } catch (e: Exception) { null }
          promise.resolve(found?.let(::toMap))
        }.start()
      }
    } catch (e: Exception) {
      promise.resolve(null as Any?)
    }
  }

  private fun toMap(a: Address): Map<String, String?> = mapOf(
    "street" to a.thoroughfare,
    "area" to a.subLocality,
    "city" to a.locality,
    "line" to if (a.maxAddressLineIndex >= 0) a.getAddressLine(0) else null,
  )
}
