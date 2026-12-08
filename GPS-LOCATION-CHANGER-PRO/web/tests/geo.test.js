const test = require('node:test');
const assert = require('node:assert/strict');
const Geo = require('../geo.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} ≉ ${b} (±${tol})`);
const paris = { lat: 48.8566, lon: 2.3522, alt: 0 };
const london = { lat: 51.5074, lon: -0.1278, alt: 0 };

test('distance Paris–Londres ≈ 344 km', () => near(Geo.distance(paris, london), 343500, 1500));
test('cap nord / est', () => {
  near(Geo.bearing({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }), 0, 1e-6);
  near(Geo.bearing({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }), 90, 1e-6);
});
test('interpolation : extrémités, milieu, antiméridien', () => {
  near(Geo.distance(Geo.interpolate(paris, london, 0), paris), 0, 0.5);
  near(Geo.distance(Geo.interpolate(paris, london, 1), london), 0, 0.5);
  const mid = Geo.interpolate(paris, london, 0.5);
  near(Geo.distance(paris, mid), Geo.distance(mid, london), 1);
  near(Math.abs(Geo.interpolate({ lat: 0, lon: 179 }, { lat: 0, lon: -179 }, 0.5).lon), 180, 1e-6);
});
test('analyse de coordonnées', () => {
  const cases = [
    ['48.8584, 2.2945', 48.8584, 2.2945], ['48.8584 2.2945', 48.8584, 2.2945],
    ['48,8584 ; 2,2945', 48.8584, 2.2945], ['-33.8568,151.2153', -33.8568, 151.2153],
    ['48°51\'30.2"N 2°17\'40.2"E', 48.85839, 2.2945], ['40°42\'46"N 74°0\'22"O', 40.71278, -74.00611],
  ];
  for (const [t, lat, lon] of cases) {
    const p = Geo.parseCoordinates(t);
    assert.ok(p, t); near(p.lat, lat, 1e-4, t); near(p.lon, lon, 1e-4, t);
  }
  for (const t of ['Tour Eiffel', '12 rue de la Paix', '95, 10', '10, 190', '']) assert.equal(Geo.parseCoordinates(t), null, t);
});
test('simulateur : vitesse, segments, arrivée, boucle', () => {
  const a = { lat: 48, lon: 2, alt: 0 }, b = { lat: 48, lon: 2.01, alt: 0 }, c = { lat: 48.01, lon: 2.01, alt: 0 };
  const sim = Geo.createSimulator([a, b, c], 10);
  near(Geo.distance(a, sim.sampleAt(30).point), 300, 1);
  near(sim.sampleAt(30).bearing, 90, 0.5);
  const s2 = sim.sampleAt((Geo.distance(a, b) + 100) / 10);
  near(Geo.distance(b, s2.point), 100, 1);
  const end = sim.sampleAt(sim.totalDuration + 5);
  assert.equal(end.finished, true); near(Geo.distance(end.point, c), 0, 0.5);
  const loop = Geo.createSimulator([a, b], 10, true);
  near(Geo.distance(a, loop.sampleAt(loop.totalDuration + 20).point), 200, 1);
  assert.equal(Geo.createSimulator([a], 5).sampleAt(100).speed, 0);
  assert.throws(() => Geo.createSimulator([], 1));
});
test('GPX aller-retour + compatibilité', () => {
  const pts = [{ lat: 48.8584, lon: 2.2945, alt: 35 }, { lat: 48.8606, lon: 2.3376, alt: 40 }];
  const xml = Geo.toGpx(pts, 10);
  assert.match(xml, /<time>2026-01-01T12:00:00Z<\/time>/);
  const back = Geo.parseGpx(xml);
  assert.equal(back.length, 2); near(back[1].alt, 40, 1e-6); near(back[0].lat, 48.8584, 1e-6);
  assert.ok(!Geo.toGpx(pts.slice(0, 1)).includes('<time>'));
  assert.deepEqual(Geo.parseGpx('<trkpt lat="1.5" lon="2.5"><ele>10</ele></trkpt><trkpt lon=\'3.5\' lat=\'-4.5\'/>'),
    [{ lat: 1.5, lon: 2.5, alt: 10 }, { lat: -4.5, lon: 3.5, alt: 0 }]);
});
