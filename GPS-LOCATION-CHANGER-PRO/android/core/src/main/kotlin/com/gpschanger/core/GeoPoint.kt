package com.gpschanger.core

import kotlin.math.abs

/** Une position géographique (degrés décimaux WGS84, altitude en mètres). */
data class GeoPoint(
    val latitude: Double,
    val longitude: Double,
    val altitude: Double = 0.0,
) {
    init {
        require(latitude in -90.0..90.0) { "Latitude hors limites : $latitude" }
        require(longitude in -180.0..180.0) { "Longitude hors limites : $longitude" }
    }

    fun format(decimals: Int = 6): String {
        val lat = "%.${decimals}f".format(java.util.Locale.US, latitude)
        val lon = "%.${decimals}f".format(java.util.Locale.US, longitude)
        return "$lat, $lon"
    }

    fun isCloseTo(other: GeoPoint, meters: Double = 0.5): Boolean =
        Geo.distanceMeters(this, other) <= meters && abs(altitude - other.altitude) <= meters
}
