package com.gpschanger.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class GpxAndFavoritesTest {
    private val pts = listOf(GeoPoint(48.8584, 2.2945, 35.0), GeoPoint(48.8606, 2.3376, 40.0))

    @Test fun gpxRoundTrip() {
        val xml = Gpx.write(pts, speedMps = 10.0)
        assertTrue(xml.contains("<time>2026-01-01T12:00:00Z</time>"))
        val back = Gpx.parse(xml)
        assertEquals(2, back.size)
        assertTrue(back[0].isCloseTo(pts[0]))
        assertEquals(40.0, back[1].altitude, 1e-6)
    }

    @Test fun singlePointGpxHasNoTime() {
        val xml = Gpx.write(pts.take(1))
        assertTrue(!xml.contains("<time>"))
    }

    @Test fun gpxParsesTrackPointsAndSelfClosingTags() {
        val xml = """
            <gpx><trk><trkseg>
              <trkpt lat="1.5" lon="2.5"><ele>10</ele></trkpt>
              <trkpt lon='3.5' lat='-4.5'/>
            </trkseg></trk></gpx>
        """.trimIndent()
        val p = Gpx.parse(xml)
        assertEquals(listOf(GeoPoint(1.5, 2.5, 10.0), GeoPoint(-4.5, 3.5)), p)
    }

    @Test fun favoritesRoundTripAndIgnoreBadLines() {
        val favs = listOf(Favorite("1", "Maison\tchez moi", pts[0]), Favorite("2", "Louvre", pts[1]))
        val decoded = FavoritesCodec.decode(FavoritesCodec.encode(favs) + "\nligne cassée")
        assertEquals(2, decoded.size)
        assertEquals("Maison chez moi", decoded[0].name)
        assertEquals(pts[1], decoded[1].point)
    }
}
