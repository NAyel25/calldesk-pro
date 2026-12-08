package com.gpschanger.core

/**
 * Reconnaît des coordonnées saisies à la main :
 *  - "48.8584, 2.2945"   "48.8584 2.2945"   "48,8584 ; 2,2945"
 *  - "48°51'30.2\"N 2°17'40.2\"E" (degrés, minutes, secondes)
 * Renvoie null si le texte ne ressemble pas à des coordonnées (=> recherche d'adresse).
 */
object CoordinateParser {
    private val decimal = Regex(
        """^\s*([+-]?\d{1,2}(?:[.,]\d+)?)\s*[,; ]\s*([+-]?\d{1,3}(?:[.,]\d+)?)\s*$"""
    )
    private val decimalDot = Regex(
        """^\s*([+-]?\d{1,2}(?:\.\d+)?)\s*,\s*([+-]?\d{1,3}(?:\.\d+)?)\s*$"""
    )
    private val dms = Regex(
        """(\d{1,3})\s*°\s*(?:(\d{1,2})\s*['′]\s*)?(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:"|″|'')\s*)?([NSEWO])""",
        RegexOption.IGNORE_CASE
    )

    fun parse(input: String): GeoPoint? {
        val text = input.trim()
        if (text.isEmpty()) return null

        // "48.85, 2.29" : la virgule est un séparateur, pas une décimale.
        decimalDot.matchEntire(text)?.let { m ->
            return build(m.groupValues[1].toDouble(), m.groupValues[2].toDouble())
        }
        decimal.matchEntire(text)?.let { m ->
            val lat = m.groupValues[1].replace(',', '.').toDoubleOrNull() ?: return null
            val lon = m.groupValues[2].replace(',', '.').toDoubleOrNull() ?: return null
            return build(lat, lon)
        }

        val parts = dms.findAll(text).toList()
        if (parts.size == 2) {
            var lat: Double? = null
            var lon: Double? = null
            for (p in parts) {
                val d = p.groupValues[1].toDouble()
                val m = p.groupValues[2].toDoubleOrNull() ?: 0.0
                val s = p.groupValues[3].replace(',', '.').toDoubleOrNull() ?: 0.0
                val value = d + m / 60.0 + s / 3600.0
                when (p.groupValues[4].uppercase()) {
                    "N" -> lat = value
                    "S" -> lat = -value
                    "E" -> lon = value
                    "W", "O" -> lon = -value
                }
            }
            if (lat != null && lon != null) return build(lat, lon)
        }
        return null
    }

    private fun build(lat: Double, lon: Double): GeoPoint? =
        if (lat in -90.0..90.0 && lon in -180.0..180.0) GeoPoint(lat, lon) else null
}
