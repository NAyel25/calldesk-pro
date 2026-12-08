/* GPS Location Changer Pro — console web (carte, recherche, trajets, favoris, export GPX). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const fmt = (v, d = 6) => Number(v).toFixed(d);
  const FAV_KEY = 'glcp.favorites.v1';

  const state = {
    mode: 'point',
    target: { lat: 48.85837, lon: 2.294481, alt: 0 }, // Tour Eiffel
    route: [],
    alt: 35, acc: 5,
    speed: Geo.SPEEDS.walk,
    loop: false,
    running: false,
    favorites: loadFavorites(),
  };

  // ---------------- Carte ----------------
  const map = L.map('map', { zoomControl: false, worldCopyJump: true, minZoom: 2 }).setView([state.target.lat, state.target.lon], 15);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 19, subdomains: 'abcd',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/">CARTO</a>',
  }).addTo(map);

  const icon = (cls) => L.divIcon({ className: '', html: `<div class="${cls}"></div>`, iconSize: [26, 26], iconAnchor: [13, 13] });
  const layer = L.layerGroup().addTo(map);
  const line = L.polyline([], { color: '#7c5cff', weight: 4, opacity: .9 }).addTo(map);
  let liveMarker = null;

  function points() {
    return (state.mode === 'point' ? [state.target] : state.route).map((p) => ({ ...p, alt: state.alt }));
  }

  function drawPoints() {
    layer.clearLayers();
    const pts = state.mode === 'point' ? [state.target] : state.route;
    pts.forEach((p, i) => {
      const cls = state.mode === 'point' ? 'pin' : `wp ${i === 0 ? 'first' : ''} ${i === pts.length - 1 && i > 0 ? 'last' : ''}`;
      const m = L.marker([p.lat, p.lon], { icon: icon(cls), draggable: !state.running, keyboard: false }).addTo(layer);
      m.on('dragend', () => {
        const ll = m.getLatLng().wrap();
        const np = { lat: ll.lat, lon: ll.lng, alt: 0 };
        if (state.mode === 'point') state.target = np; else state.route[i] = np;
        render();
      });
    });
    line.setLatLngs(state.mode === 'route' ? state.route.map((p) => [p.lat, p.lon]) : []);
  }

  map.on('click', (e) => {
    if (state.running) return;
    const ll = e.latlng.wrap();
    const p = { lat: ll.lat, lon: ll.lng, alt: 0 };
    if (state.mode === 'point') state.target = p; else state.route.push(p);
    hideResults();
    render();
  });

  // ---------------- Rendu du panneau ----------------
  function showMetrics(p) {
    $('mLat').textContent = p ? fmt(p.lat) : '—';
    $('mLon').textContent = p ? fmt(p.lon) : '—';
    $('mAlt').textContent = `${Math.round(state.alt)} m`;
    $('mAcc').textContent = `± ${Math.round(state.acc)} m`;
  }

  function render() {
    drawPoints();
    document.querySelectorAll('.segmented button').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.mode));
    $('hintPoint').hidden = state.mode !== 'point';
    $('routeBox').hidden = state.mode !== 'route';
    const dist = state.route.slice(1).reduce((s, p, i) => s + Geo.distance(state.route[i], p), 0);
    const mins = state.route.length > 1 ? Math.round(dist / state.speed / 60) : 0;
    $('routeInfo').textContent = `${state.route.length} point(s) · ${(dist / 1000).toFixed(2)} km · ${mins} min`;
    const kmh = Math.round(state.speed * 3.6);
    $('speed').value = kmh;
    $('speedLabel').textContent = `${kmh} km/h`;
    document.querySelectorAll('#speedChips button').forEach((b) =>
      b.classList.toggle('active', Math.abs(Geo.SPEEDS[b.dataset.speed] - state.speed) < 0.05));
    $('loop').checked = state.loop;
    $('altLabel').textContent = `${Math.round(state.alt)} m`;
    $('accLabel').textContent = `± ${Math.round(state.acc)} m`;
    const first = points()[0];
    $('adbCmd').textContent = first
      ? `adb emu geo fix ${fmt(first.lon)} ${fmt(first.lat)} ${Math.round(state.alt)}`
      : 'Ajoutez un point sur la carte.';
    if (!state.running) showMetrics(first);
  }

  // ---------------- Recherche ----------------
  let searchCtrl = null;
  $('search').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('q').value.trim();
    if (!q) return;
    const coords = Geo.parseCoordinates(q);
    if (coords) return selectPoint(coords, 16);
    searchCtrl?.abort();
    searchCtrl = new AbortController();
    $('spinner').hidden = false;
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { signal: searchCtrl.signal, headers: { 'Accept-Language': 'fr' } });
      if (!res.ok) throw new Error(`service indisponible (${res.status})`);
      const data = await res.json();
      showResults(data.map((r) => ({ label: r.display_name, point: { lat: +r.lat, lon: +r.lon, alt: 0 } })));
      if (!data.length) toast(`Aucun résultat pour « ${q} »`);
    } catch (err) {
      if (err.name !== 'AbortError') toast(`Recherche impossible : ${err.message}`);
    } finally {
      $('spinner').hidden = true;
    }
  });

  function showResults(list) {
    const ul = $('results');
    ul.innerHTML = '';
    list.forEach((r) => {
      const li = document.createElement('li');
      li.tabIndex = 0;
      li.textContent = r.label;
      const pick = () => { $('q').value = r.label.split(',')[0]; selectPoint(r.point, 16); };
      li.addEventListener('click', pick);
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(); });
      ul.appendChild(li);
    });
    ul.hidden = !list.length;
  }
  function hideResults() { $('results').hidden = true; }

  function selectPoint(p, zoom) {
    if (state.running) stop();
    if (state.mode === 'point') state.target = p; else state.route.push(p);
    hideResults();
    map.flyTo([p.lat, p.lon], zoom ?? map.getZoom(), { duration: 0.8 });
    render();
  }

  // ---------------- Réglages ----------------
  document.querySelectorAll('.segmented button').forEach((b) =>
    b.addEventListener('click', () => { state.mode = b.dataset.mode; render(); }));
  document.querySelectorAll('#speedChips button').forEach((b) =>
    b.addEventListener('click', () => { state.speed = Geo.SPEEDS[b.dataset.speed]; render(); }));
  $('speed').addEventListener('input', (e) => { state.speed = e.target.value / 3.6; render(); });
  $('loop').addEventListener('change', (e) => { state.loop = e.target.checked; });
  $('alt').addEventListener('input', (e) => { state.alt = +e.target.value; render(); });
  $('acc').addEventListener('input', (e) => { state.acc = +e.target.value; render(); });
  $('btnUndo').addEventListener('click', () => { state.route.pop(); render(); });
  $('btnClear').addEventListener('click', () => { state.route = []; render(); });

  // ---------------- Aperçu de la simulation ----------------
  let timer = null;
  function start() {
    const pts = points();
    if (state.mode === 'route' && pts.length < 2) return toast('Ajoutez au moins 2 points au trajet.');
    const sim = Geo.createSimulator(pts, state.speed, state.loop);
    const t0 = performance.now();
    state.running = true;
    $('panel').classList.add('running');
    $('dot').parentElement.classList.add('running');
    $('statusText').textContent = 'Aperçu en cours';
    $('btnStart').textContent = '■ Arrêter';
    $('btnStart').classList.add('stop');
    $('progressWrap').hidden = state.mode !== 'route';
    drawPoints();
    liveMarker = L.marker([pts[0].lat, pts[0].lon], { icon: icon('live'), interactive: false, zIndexOffset: 1000 }).addTo(map);
    const tick = () => {
      const s = sim.sampleAt((performance.now() - t0) / 1000);
      liveMarker.setLatLng([s.point.lat, s.point.lon]);
      showMetrics(s.point);
      $('progress').style.width = `${(s.progress * 100).toFixed(1)}%`;
      $('statusText').textContent = s.finished ? 'Arrivé à destination' : state.mode === 'route'
        ? `Aperçu en cours · ${Math.round(s.speed * 3.6)} km/h` : 'Position fixe';
      if (!map.getBounds().pad(-0.2).contains([s.point.lat, s.point.lon])) map.panTo([s.point.lat, s.point.lon]);
    };
    tick();
    timer = setInterval(tick, 250);
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    state.running = false;
    liveMarker?.remove();
    liveMarker = null;
    $('panel').classList.remove('running');
    $('dot').parentElement.classList.remove('running');
    $('statusText').textContent = 'Aperçu arrêté';
    $('btnStart').textContent = "▶ Lancer l'aperçu";
    $('btnStart').classList.remove('stop');
    $('progressWrap').hidden = true;
    render();
  }
  $('btnStart').addEventListener('click', () => (state.running ? stop() : start()));

  // ---------------- GPX ----------------
  $('btnExport').addEventListener('click', () => {
    const pts = points();
    if (!pts.length) return toast('Aucun point à exporter.');
    const blob = new Blob([Geo.toGpx(pts, state.speed)], { type: 'application/gpx+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = state.mode === 'point' ? 'position.gpx' : 'trajet.gpx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Fichier GPX exporté');
  });
  $('btnImport').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const pts = Geo.parseGpx(await file.text());
    if (!pts.length) return toast('Aucun point trouvé dans ce fichier.');
    if (state.running) stop();
    state.alt = pts[0].alt || state.alt;
    if (pts.length === 1) { state.mode = 'point'; state.target = pts[0]; }
    else { state.mode = 'route'; state.route = pts; }
    map.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lon])).pad(0.3), { maxZoom: 16 });
    render();
    toast(`${pts.length} point(s) importé(s)`);
  });

  // ---------------- Favoris ----------------
  function loadFavorites() {
    try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch { return []; }
  }
  function saveFavorites() { localStorage.setItem(FAV_KEY, JSON.stringify(state.favorites)); }
  function renderFavorites() {
    const ul = $('favList');
    ul.innerHTML = '';
    state.favorites.forEach((f) => {
      const li = document.createElement('li');
      const name = document.createElement('div');
      name.className = 'name';
      name.textContent = `★ ${f.name}`;
      const small = document.createElement('small');
      small.textContent = `${fmt(f.lat, 5)}, ${fmt(f.lon, 5)}`;
      name.appendChild(small);
      const del = document.createElement('button');
      del.textContent = '🗑';
      del.title = 'Supprimer';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        state.favorites = state.favorites.filter((x) => x.id !== f.id);
        saveFavorites(); renderFavorites();
      });
      li.append(name, del);
      li.addEventListener('click', () => { $('favDialog').close(); state.alt = f.alt ?? state.alt; selectPoint({ lat: f.lat, lon: f.lon, alt: 0 }, 16); });
      ul.appendChild(li);
    });
    $('favEmpty').hidden = state.favorites.length > 0;
  }
  $('btnFav').addEventListener('click', () => { renderFavorites(); $('favDialog').showModal(); });
  $('btnAddFav').addEventListener('click', () => {
    const p = state.mode === 'point' ? state.target : state.route[state.route.length - 1];
    if (!p) return toast('Aucune position à enregistrer.');
    const name = prompt('Nom du favori :', '')?.trim();
    if (name === undefined) return;
    state.favorites.push({ id: Date.now().toString(36), name: name || `${fmt(p.lat, 4)}, ${fmt(p.lon, 4)}`, lat: p.lat, lon: p.lon, alt: state.alt });
    saveFavorites();
    toast('Ajouté aux favoris');
  });

  // ---------------- Développeur / aide ----------------
  $('btnDev').addEventListener('click', () => $('devDialog').showModal());
  $('howto').addEventListener('click', (e) => { e.preventDefault(); $('helpDialog').showModal(); });
  $('copyAdb').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('adbCmd').textContent); toast('Commande copiée'); }
    catch { toast('Copie impossible : sélectionnez le texte manuellement'); }
  });
  $('readReal').addEventListener('click', () => {
    if (!navigator.geolocation) return ($('realPos').textContent = 'API Geolocation non disponible.');
    $('realPos').textContent = 'Lecture…';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = pos.coords;
        $('realPos').textContent = `${fmt(c.latitude)}, ${fmt(c.longitude)}\naltitude ${c.altitude == null ? '—' : Math.round(c.altitude) + ' m'} · ± ${Math.round(c.accuracy)} m`;
      },
      (err) => ($('realPos').textContent = `Erreur : ${err.message}`),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  });

  let toastTimer;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 2600);
  }

  $('alt').value = state.alt;
  $('acc').value = state.acc;
  render();
})();
