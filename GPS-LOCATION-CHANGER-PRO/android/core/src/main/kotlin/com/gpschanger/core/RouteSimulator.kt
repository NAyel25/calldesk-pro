package com.gpschanger.core

/** État instantané de la simulation. */
data class SimulationSample(
    val point: GeoPoint,
    val bearingDegrees: Double,
    val speedMps: Double,
    val progress: Double,       // 0..1 sur l'ensemble du trajet
    val finished: Boolean,
)

/**
 * Simule un déplacement à vitesse constante le long d'une suite de points.
 * Avec un seul point, la position reste fixe (vitesse nulle).
 */
class RouteSimulator(
    waypoints: List<GeoPoint>,
    val speedMps: Double,
    val loop: Boolean = false,
) {
    val waypoints: List<GeoPoint> = waypoints.toList()
    private val segmentLengths: DoubleArray
    val totalDistanceMeters: Double

    init {
        require(this.waypoints.isNotEmpty()) { "Au moins un point est requis" }
        require(speedMps > 0.0) { "La vitesse doit être positive" }
        segmentLengths = DoubleArray(this.waypoints.size - 1) { i ->
            Geo.distanceMeters(this.waypoints[i], this.waypoints[i + 1])
        }
        totalDistanceMeters = segmentLengths.sum()
    }

    val totalDurationSeconds: Double
        get() = totalDistanceMeters / speedMps

    fun sampleAt(elapsedSeconds: Double): SimulationSample {
        if (waypoints.size == 1 || totalDistanceMeters < 0.01) {
            return SimulationSample(waypoints.first(), 0.0, 0.0, 1.0, finished = waypoints.size > 1)
        }
        var distance = (elapsedSeconds.coerceAtLeast(0.0)) * speedMps
        if (loop) {
            distance %= totalDistanceMeters
        } else if (distance >= totalDistanceMeters) {
            val last = waypoints.last()
            val n = waypoints.size
            return SimulationSample(
                last, Geo.bearingDegrees(waypoints[n - 2], last), 0.0, 1.0, finished = true
            )
        }
        var travelled = 0.0
        for (i in segmentLengths.indices) {
            val len = segmentLengths[i]
            if (distance <= travelled + len || i == segmentLengths.lastIndex) {
                val a = waypoints[i]
                val b = waypoints[i + 1]
                val f = if (len > 0) (distance - travelled) / len else 1.0
                return SimulationSample(
                    point = Geo.interpolate(a, b, f),
                    bearingDegrees = Geo.bearingDegrees(a, b),
                    speedMps = speedMps,
                    progress = distance / totalDistanceMeters,
                    finished = false,
                )
            }
            travelled += len
        }
        error("inaccessible")
    }

    companion object {
        /** Vitesses prédéfinies (m/s). */
        const val WALK = 1.4
        const val RUN = 3.0
        const val BIKE = 5.5
        const val CAR = 13.9
    }
}
