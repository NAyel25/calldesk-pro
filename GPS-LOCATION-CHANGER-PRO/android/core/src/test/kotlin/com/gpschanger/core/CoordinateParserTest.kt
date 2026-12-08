package com.gpschanger.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull

class CoordinateParserTest {
    private fun check(text: String, lat: Double, lon: Double) {
        val p = assertNotNull(CoordinateParser.parse(text), text)
        assertEquals(lat, p.latitude, 1e-4, text)
        assertEquals(lon, p.longitude, 1e-4, text)
    }

    @Test fun decimalForms() {
        check("48.8584, 2.2945", 48.8584, 2.2945)
        check("48.8584 2.2945", 48.8584, 2.2945)
        check("-33.8568,151.2153", -33.8568, 151.2153)
        check("48,8584 ; 2,2945", 48.8584, 2.2945)
        check("  40.7128 -74.0060 ", 40.7128, -74.0060)
    }

    @Test fun dmsForms() {
        check("48°51'30.2\"N 2°17'40.2\"E", 48.85839, 2.29450)
        check("33°52'S 151°13'E", -33.86667, 151.21667)
        check("40°42'46\"N 74°0'22\"O", 40.71278, -74.00611)
    }

    @Test fun rejectsTextAndOutOfRange() {
        assertNull(CoordinateParser.parse("Tour Eiffel"))
        assertNull(CoordinateParser.parse("12 rue de la Paix"))
        assertNull(CoordinateParser.parse("95.0, 10.0"))
        assertNull(CoordinateParser.parse("10.0, 190.0"))
        assertNull(CoordinateParser.parse(""))
    }
}
