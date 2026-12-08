package com.gpschanger.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class RouteSimulatorTest {
    private val a = GeoPoint(48.0, 2.0)
    private val b = GeoPoint(48.0, 2.01)   // ~744 m vers l'est
    private val c = GeoPoint(48.01, 2.01)  // ~1112 m vers le nord

    @Test fun singlePointStaysFixed() {
        val sim = RouteSimulator(listOf(a), speedMps = 10.0)
        val s = sim.sampleAt(1000.0)
        assertTrue(s.point.isCloseTo(a))
        assertEquals(0.0, s.speedMps)
        assertFalse(s.finished)
    }

    @Test fun movesAtConstantSpeed() {
        val sim = RouteSimulator(listOf(a, b, c), speedMps = 10.0)
        val s = sim.sampleAt(30.0)
        assertEquals(300.0, Geo.distanceMeters(a, s.point), 1.0)
        assertEquals(90.0, s.bearingDegrees, 0.5)
        assertEquals(10.0, s.speedMps)
    }

    @Test fun switchesToSecondSegment() {
        val sim = RouteSimulator(listOf(a, b, c), speedMps = 10.0)
        val ab = Geo.distanceMeters(a, b)
        val s = sim.sampleAt((ab + 100.0) / 10.0)
        assertEquals(100.0, Geo.distanceMeters(b, s.point), 1.0)
        assertEquals(0.0, s.bearingDegrees, 0.5)
    }

    @Test fun finishesAtLastPoint() {
        val sim = RouteSimulator(listOf(a, b, c), speedMps = 10.0)
        val s = sim.sampleAt(sim.totalDurationSeconds + 5)
        assertTrue(s.finished)
        assertTrue(s.point.isCloseTo(c))
        assertEquals(1.0, s.progress)
    }

    @Test fun loopsBackToStart() {
        val sim = RouteSimulator(listOf(a, b), speedMps = 10.0, loop = true)
        val s = sim.sampleAt(sim.totalDurationSeconds + 20.0)
        assertFalse(s.finished)
        assertEquals(200.0, Geo.distanceMeters(a, s.point), 1.0)
    }

    @Test fun rejectsInvalidInput() {
        assertFailsWith<IllegalArgumentException> { RouteSimulator(emptyList(), 1.0) }
        assertFailsWith<IllegalArgumentException> { RouteSimulator(listOf(a), 0.0) }
    }
}
