package com.gpschanger.app.data

import com.gpschanger.core.GeoPoint
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

data class SearchResult(val label: String, val point: GeoPoint)

/**
 * Recherche d'adresses via Nominatim (OpenStreetMap), gratuit et sans clé.
 * Règle d'usage : 1 requête/seconde maximum, User-Agent identifiant l'application.
 */
class GeocodingClient(private val endpoint: String = "https://nominatim.openstreetmap.org") {
    suspend fun search(query: String, language: String = "fr"): List<SearchResult> = withContext(Dispatchers.IO) {
        val q = URLEncoder.encode(query.trim(), "UTF-8")
        val url = URL("$endpoint/search?format=jsonv2&limit=8&q=$q")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            connectTimeout = 10_000
            readTimeout = 10_000
            setRequestProperty("User-Agent", "GPSLocationChangerPro/1.0 (Android)")
            setRequestProperty("Accept-Language", language)
        }
        try {
            if (conn.responseCode != 200) throw IllegalStateException("Service de recherche indisponible (${conn.responseCode})")
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val arr = JSONArray(body)
            (0 until arr.length()).mapNotNull { i ->
                val o = arr.getJSONObject(i)
                val lat = o.optString("lat").toDoubleOrNull() ?: return@mapNotNull null
                val lon = o.optString("lon").toDoubleOrNull() ?: return@mapNotNull null
                SearchResult(o.optString("display_name"), GeoPoint(lat, lon))
            }
        } finally {
            conn.disconnect()
        }
    }
}
