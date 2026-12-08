package com.gpschanger.core

/** Une position favorite. */
data class Favorite(
    val id: String,
    val name: String,
    val point: GeoPoint,
)

/**
 * Sérialisation minimale des favoris en texte (une ligne par favori, champs séparés par des tabulations).
 * Pas de dépendance JSON : le module reste du Kotlin pur, testable partout.
 */
object FavoritesCodec {
    fun encode(list: List<Favorite>): String = list.joinToString("\n") { f ->
        listOf(f.id, clean(f.name), f.point.latitude, f.point.longitude, f.point.altitude).joinToString("\t")
    }

    fun decode(text: String): List<Favorite> = text.lineSequence().mapNotNull { line ->
        val p = line.split('\t')
        if (p.size != 5) return@mapNotNull null
        val lat = p[2].toDoubleOrNull() ?: return@mapNotNull null
        val lon = p[3].toDoubleOrNull() ?: return@mapNotNull null
        val alt = p[4].toDoubleOrNull() ?: 0.0
        runCatching { Favorite(p[0], p[1], GeoPoint(lat, lon, alt)) }.getOrNull()
    }.toList()

    private fun clean(s: String) = s.replace('\t', ' ').replace('\n', ' ').trim()
}
