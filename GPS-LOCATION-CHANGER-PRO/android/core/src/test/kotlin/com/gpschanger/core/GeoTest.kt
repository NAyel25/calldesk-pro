package com.gpschanger.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class GeoTest {
    private val paris = GeoPoint(48.8566, 2.3522)
    private val london = GeoPoint(51.5074, -0.1278)

    @Test fun distanceParisLondonIsAbout344km() {
        assertEquals(343_500.0, Geo.distanceMeters(paris, london), 1_500.0)
    }

    @Test fun distanceToSelfIsZero() {
        assertEquals(0.0, Geo.distanceMeters(paris, paris), 1e-6)
    }

    @Test fun bearingDueNorthAndEast() {
        assertEquals(0.0, Geo.bearingDegrees(GeoPoint(0.0, 0.0), GeoPoint(1.0, 0.0)), 1e-6)
        assertEquals(90.0, Geo.bearingDegrees(GeoPoint(0.0, 0.0), GeoPoint(0.0, 1.0)), 1e-6)
    }

    @Test fun interpolateEndpointsAndMiddle() {
        assertTrue(Geo.interpolate(paris, london, 0.0).isCloseTo(paris))
        assertTrue(Geo.interpolate(paris, london, 1.0).isCloseTo(london))
        val mid = Geo.interpolate(paris, london, 0.5)
        assertEquals(Geo.distanceMeters(paris, mid), Geo.distanceMeters(mid, london), 1.0)
    }

    @Test fun interpolateAcrossAntimeridianStaysInRange() {
        val a = GeoPoint(0.0, 179.0)
        val b = GeoPoint(0.0, -179.0)
        val mid = Geo.interpolate(a, b, 0.5)
        assertEquals(180.0, kotlin.math.abs(mid.longitude), 1e-6)
    }

    @Test fun interpolateAltitudeLinearly() {
        val p = Geo.interpolate(GeoPoint(0.0, 0.0, 0.0), GeoPoint(0.0, 0.01, 100.0), 0.25)
        assertEquals(25.0, p.altitude, 1e-9)
    }
}
