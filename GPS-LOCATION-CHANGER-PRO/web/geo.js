/* GPS Location Changer Pro — calculs GPS (même logique que le module Kotlin "core").
 * Utilisable dans le navigateur (window.Geo) et dans Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Geo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const R = 6371008.8;
  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;

  const SPEEDS = { walk: 1.4, run: 3.0, bike: 5.5, car: 13.9 };

  function point(lat, lon, alt = 0) {
    if (!(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180)) throw new RangeError('Coordonnées hors limites');
    return { lat, lon, alt };
  }

  function distance(a, b) {
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
  }

  function bearing(a, b) {
    const φ1 = rad(a.lat), φ2 = rad(b.lat), Δλ = rad(b.lon - a.lon);
    const y = Math.sin(Δλ) * Math.cos(φ2);
    const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
    return (deg(Math.atan2(y, x)) + 360) % 360;
  }

  function interpolate(a, b, f) {
    f = Math.min(1, Math.max(0, f));
    const alt = (a.alt || 0) + ((b.alt || 0) - (a.alt || 0)) * f;
    const δ = distance(a, b) / R;
    if (δ < 1e-12) return { lat: a.lat, lon: a.lon, alt };
    const φ1 = rad(a.lat), λ1 = rad(a.lon), φ2 = rad(b.lat), λ2 = rad(b.lon);
    const A = Math.sin((1 - f) * δ) / Math.sin(δ), B = Math.sin(f * δ) / Math.sin(δ);
    const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
    const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
    const z = A * Math.sin(φ1) + B * Math.sin(φ2);
    return { lat: deg(Math.atan2(z, Math.hypot(x, y))), lon: ((deg(Math.atan2(y, x)) + 540) % 360) - 180, alt };
  }

  /** "48.85, 2.29" · "48,85 ; 2,29" · "48°51'30"N 2°17'40"E" → {lat, lon} ou null */
  function parseCoordinates(input) {
    const text = String(input || '').trim();
    if (!text) return null;
    const ok = (lat, lon) => (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 ? { lat, lon, alt: 0 } : null);
    let m = text.match(/^([+-]?\d{1,2}(?:\.\d+)?)\s*,\s*([+-]?\d{1,3}(?:\.\d+)?)$/);
    if (m) return ok(+m[1], +m[2]);
    m = text.match(/^([+-]?\d{1,2}(?:[.,]\d+)?)\s*[,; ]\s*([+-]?\d{1,3}(?:[.,]\d+)?)$/);
    if (m) return ok(+m[1].replace(',', '.'), +m[2].replace(',', '.'));
    const re = /(\d{1,3})\s*°\s*(?:(\d{1,2})\s*['′]\s*)?(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:"|″|'')\s*)?([NSEWO])/gi;
    const parts = [...text.matchAll(re)];
    if (parts.length === 2) {
      let lat = null, lon = null;
      for (const p of parts) {
        const v = +p[1] + (+(p[2] || 0)) / 60 + (+(String(p[3] || 0).replace(',', '.'))) / 3600;
        const h = p[4].toUpperCase();
        if (h === 'N') lat = v; else if (h === 'S') lat = -v;
        else if (h === 'E') lon = v; else lon = -v;
      }
      if (lat !== null && lon !== null) return ok(lat, lon);
    }
    return null;
  }

  /** Simulation à vitesse constante le long des points. */
  function createSimulator(points, speed, loop = false) {
    if (!points.length) throw new Error('Au moins un point est requis');
    if (!(speed > 0)) throw new Error('La vitesse doit être positive');
    const seg = points.slice(1).map((p, i) => distance(points[i], p));
    const total = seg.reduce((s, d) => s + d, 0);
    return {
      totalDistance: total,
      totalDuration: total / speed,
      sampleAt(t) {
        if (points.length === 1 || total < 0.01)
          return { point: points[0], bearing: 0, speed: 0, progress: 1, finished: points.length > 1 };
        let d = Math.max(0, t) * speed;
        if (loop) d %= total;
        else if (d >= total) {
          const n = points.length;
          return { point: points[n - 1], bearing: bearing(points[n - 2], points[n - 1]), speed: 0, progress: 1, finished: true };
        }
        let acc = 0;
        for (let i = 0; i < seg.length; i++) {
          if (d <= acc + seg[i] || i === seg.length - 1) {
            const f = seg[i] > 0 ? (d - acc) / seg[i] : 1;
            return { point: interpolate(points[i], points[i + 1], f), bearing: bearing(points[i], points[i + 1]), speed, progress: d / total, finished: false };
          }
          acc += seg[i];
        }
      },
    };
  }

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /** GPX compatible Xcode (Simulate Location), émulateur Android et l'app Android. */
  function toGpx(points, speed = SPEEDS.walk, name = 'GPS Location Changer Pro', start = Date.parse('2026-01-01T12:00:00Z')) {
    if (!points.length) throw new Error('Aucun point');
    let t = 0;
    const lines = ['<?xml version="1.0" encoding="UTF-8"?>',
      '<gpx version="1.1" creator="GPS Location Changer Pro" xmlns="http://www.topografix.com/GPX/1/1">',
      `  <metadata><name>${esc(name)}</name></metadata>`];
    points.forEach((p, i) => {
      if (i > 0) t += distance(points[i - 1], p) / speed;
      lines.push(`  <wpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">`);
      lines.push(`    <ele>${(p.alt || 0).toFixed(1)}</ele>`);
      if (points.length > 1) lines.push(`    <time>${new Date(start + Math.round(t * 1000)).toISOString().replace('.000Z', 'Z')}</time>`);
      lines.push(`    <name>Point ${i + 1}</name>`, '  </wpt>');
    });
    lines.push('</gpx>', '');
    return lines.join('\n');
  }

  function parseGpx(xml) {
    const out = [];
    const re = /<(wpt|trkpt|rtept)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
    for (const m of String(xml).matchAll(re)) {
      const lat = parseFloat((m[2].match(/\blat\s*=\s*["']([^"']+)["']/) || [])[1]);
      const lon = parseFloat((m[2].match(/\blon\s*=\s*["']([^"']+)["']/) || [])[1]);
      const ele = parseFloat(((m[3] || '').match(/<ele>\s*([^<]+?)\s*<\/ele>/) || [])[1]);
      if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) out.push({ lat, lon, alt: isNaN(ele) ? 0 : ele });
    }
    return out;
  }

  return { SPEEDS, point, distance, bearing, interpolate, parseCoordinates, createSimulator, toGpx, parseGpx };
});
