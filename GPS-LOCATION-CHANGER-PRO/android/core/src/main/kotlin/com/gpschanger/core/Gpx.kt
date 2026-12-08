package com.gpschanger.core

import java.time.Instant
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * Lecture / écriture de fichiers GPX.
 * Les fichiers écrits sont compatibles avec Xcode (Debug ▸ Simulate Location)
 * et l'émulateur Android (Extended controls ▸ Location ▸ Load GPX/KML).
 */
object Gpx {
    fun write(
        waypoints: List<GeoPoint>,
        speedMps: Double = RouteSimulator.WALK,
        name: String = "GPS Location Changer Pro",
        start: Instant = Instant.parse("2026-01-01T12:00:00Z"),
    ): String {
        require(waypoints.isNotEmpty())
        val sb = StringBuilder()
        sb.append("""<?xml version="1.0" encoding="UTF-8"?>""").append('\n')
        sb.append("""<gpx version="1.1" creator="GPS Location Changer Pro" xmlns="http://www.topografix.com/GPX/1/1">""").append('\n')
        sb.append("  <metadata><name>").append(escape(name)).append("</name></metadata>\n")
        var seconds = 0.0
        waypoints.forEachIndexed { i, p ->
            if (i > 0) seconds += Geo.distanceMeters(waypoints[i - 1], p) / speedMps
            val time = DateTimeFormatter.ISO_INSTANT.format(start.plusMillis((seconds * 1000).toLong()))
            sb.append("  <wpt lat=\"").append(fmt(p.latitude)).append("\" lon=\"").append(fmt(p.longitude)).append("\">\n")
            sb.append("    <ele>").append(fmt(p.altitude, 1)).append("</ele>\n")
            // Xcode lit les <wpt> et rejoue le trajet en se basant sur les horodatages.
            if (waypoints.size > 1) sb.append("    <time>").append(time).append("</time>\n")
            sb.append("    <name>").append(escape("Point ${i + 1}")).append("</name>\n")
            sb.append("  </wpt>\n")
        }
        sb.append("</gpx>\n")
        return sb.toString()
    }

    private val pointTag = Regex("""<(wpt|trkpt|rtept)\b([^>]*)>(.*?)</\1>|<(wpt|trkpt|rtept)\b([^>]*)/>""", RegexOption.DOT_MATCHES_ALL)
    private val latAttr = Regex("""\blat\s*=\s*["']([-+0-9.eE]+)["']""")
    private val lonAttr = Regex("""\blon\s*=\s*["']([-+0-9.eE]+)["']""")
    private val eleTag = Regex("""<ele>\s*([-+0-9.eE]+)\s*</ele>""")

    /** Extrait les points d'un GPX (wpt, trkpt ou rtept). */
    fun parse(xml: String): List<GeoPoint> = pointTag.findAll(xml).mapNotNull { m ->
        val attrs = m.groupValues[2].ifEmpty { m.groupValues[5] }
        val body = m.groupValues[3]
        val lat = latAttr.find(attrs)?.groupValues?.get(1)?.toDoubleOrNull() ?: return@mapNotNull null
        val lon = lonAttr.find(attrs)?.groupValues?.get(1)?.toDoubleOrNull() ?: return@mapNotNull null
        val ele = eleTag.find(body)?.groupValues?.get(1)?.toDoubleOrNull() ?: 0.0
        if (lat !in -90.0..90.0 || lon !in -180.0..180.0) null else GeoPoint(lat, lon, ele)
    }.toList()

    private fun fmt(v: Double, decimals: Int = 7) = "%.${decimals}f".format(Locale.US, v)
    private fun escape(s: String) = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
}
