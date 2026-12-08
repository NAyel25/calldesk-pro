package com.gpschanger.core

import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/** Calculs géodésiques sur une sphère (précision largement suffisante pour la simulation). */
object Geo {
    const val EARTH_RADIUS_M = 6_371_008.8

    private fun rad(d: Double) = Math.toRadians(d)
    private fun deg(r: Double) = Math.toDegrees(r)

    /** Distance orthodromique (Haversine) en mètres. */
    fun distanceMeters(a: GeoPoint, b: GeoPoint): Double {
        val dLat = rad(b.latitude - a.latitude)
        val dLon = rad(b.longitude - a.longitude)
        val h = sin(dLat / 2).let { it * it } +
            cos(rad(a.latitude)) * cos(rad(b.latitude)) * sin(dLon / 2).let { it * it }
        return 2 * EARTH_RADIUS_M * asin(sqrt(h.coerceIn(0.0, 1.0)))
    }

    /** Cap initial de a vers b, en degrés [0, 360). */
    fun bearingDegrees(a: GeoPoint, b: GeoPoint): Double {
        val φ1 = rad(a.latitude)
        val φ2 = rad(b.latitude)
        val Δλ = rad(b.longitude - a.longitude)
        val y = sin(Δλ) * cos(φ2)
        val x = cos(φ1) * sin(φ2) - sin(φ1) * cos(φ2) * cos(Δλ)
        return (deg(atan2(y, x)) + 360.0) % 360.0
    }

    /** Point intermédiaire sur le grand cercle entre a et b (fraction 0..1). */
    fun interpolate(a: GeoPoint, b: GeoPoint, fraction: Double): GeoPoint {
        val f = fraction.coerceIn(0.0, 1.0)
        val alt = a.altitude + (b.altitude - a.altitude) * f
        val δ = distanceMeters(a, b) / EARTH_RADIUS_M
        if (δ < 1e-12) return a.copy(altitude = alt)
        val φ1 = rad(a.latitude); val λ1 = rad(a.longitude)
        val φ2 = rad(b.latitude); val λ2 = rad(b.longitude)
        val A = sin((1 - f) * δ) / sin(δ)
        val B = sin(f * δ) / sin(δ)
        val x = A * cos(φ1) * cos(λ1) + B * cos(φ2) * cos(λ2)
        val y = A * cos(φ1) * sin(λ1) + B * cos(φ2) * sin(λ2)
        val z = A * sin(φ1) + B * sin(φ2)
        val lat = deg(atan2(z, sqrt(x * x + y * y)))
        val lon = ((deg(atan2(y, x)) + 540.0) % 360.0) - 180.0
        return GeoPoint(lat.coerceIn(-90.0, 90.0), lon.coerceIn(-180.0, 180.0), alt)
    }
}
