"use client";
import { useEffect, useRef } from "react";
import type * as Leaflet from "leaflet";
import { MAP_ATTRIBUTION, MAP_TILE_URL } from "@/lib/env";
import { formatPrice, formatPriceShort, formatSurface } from "@/lib/format";
import type { ListingSummary } from "@/lib/types";

export type Bounds = [number, number, number, number];

const FRANCE: Leaflet.LatLngBoundsExpression = [
  [42.3, -4.8],
  [51.1, 8.2],
];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function popupHtml(l: ListingSummary): string {
  const img = l.cover?.url
    ? `<img src="${esc(l.cover.url)}" alt="" loading="lazy" style="width:100%;height:140px;object-fit:cover;display:block;background:#f3efe8" onerror="this.style.display='none'"/>`
    : "";
  return `<a href="/biens/${l.id}" style="display:block;color:inherit;text-decoration:none">
    ${img}
    <div style="padding:12px 14px 14px">
      <div style="font-family:var(--font-display);font-size:24px;line-height:1">${esc(formatPrice(l.price, l.transaction))}</div>
      <div style="margin-top:6px;font-size:13px;font-weight:500">${esc(l.title)}</div>
      <div style="margin-top:3px;font-size:12px;color:#75716a">${esc(l.city)} · ${esc(formatSurface(l.surface))}${l.isDemo ? " · Démo" : ""}</div>
      <div style="margin-top:10px;font-size:12px;font-weight:600">Voir le bien →</div>
    </div></a>`;
}

/**
 * Carte interactive (Leaflet) : marqueurs de prix, zoom, déplacement,
 * synchronisation avec la liste (survol) et recherche dans la zone visible.
 */
export function ListingsMap({
  listings,
  activeId,
  onHover,
  onMoveEnd,
  fitKey,
  className,
  single,
}: {
  listings: ListingSummary[];
  activeId?: string | null;
  onHover?: (id: string | null) => void;
  /** Appelé après un déplacement initié par l'utilisateur. */
  onMoveEnd?: (bounds: Bounds) => void;
  /** Quand cette clé change, la carte se recadre sur les résultats. */
  fitKey?: string;
  className?: string;
  /** Mode fiche annonce : un seul marqueur, zoom rapproché. */
  single?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const LRef = useRef<typeof Leaflet | null>(null);
  const layerRef = useRef<Leaflet.LayerGroup | null>(null);
  const markersRef = useRef(new Map<string, Leaflet.Marker>());
  const ignoreMovesUntil = useRef(0);
  const pendingFit = useRef(false);
  const callbacks = useRef({ onHover, onMoveEnd });
  callbacks.current = { onHover, onMoveEnd };

  // Initialisation (Leaflet est chargé uniquement côté navigateur)
  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(containerRef.current, {
        zoomControl: false,
        scrollWheelZoom: !single,
        attributionControl: true,
        minZoom: 4,
        maxZoom: 18,
      });
      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.tileLayer(MAP_TILE_URL, { attribution: MAP_ATTRIBUTION, subdomains: "abcd", maxZoom: 19, detectRetina: true }).addTo(map);
      map.fitBounds(FRANCE);
      layerRef.current = L.layerGroup().addTo(map);
      map.on("moveend", () => {
        if (Date.now() < ignoreMovesUntil.current) return;
        const b = map.getBounds();
        callbacks.current.onMoveEnd?.([b.getSouth(), b.getWest(), b.getNorth(), b.getEast()]);
      });
      mapRef.current = map;
      renderMarkers();
      fit();
      // Carte masquée (vue mobile) puis affichée : recalcul de la taille et recadrage
      observer = new ResizeObserver(() => {
        if (!mapRef.current || !containerRef.current?.offsetWidth) return;
        mapRef.current.invalidateSize();
        if (pendingFit.current) fit();
      });
      observer.observe(containerRef.current);
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      markersRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function renderMarkers() {
    const L = LRef.current;
    const layer = layerRef.current;
    if (!L || !layer) return;
    layer.clearLayers();
    markersRef.current.clear();
    for (const l of listings) {
      const icon = L.divIcon({
        className: "price-marker",
        html: `<span>${esc(single ? formatPrice(l.price, l.transaction) : formatPriceShort(l.price))}</span>`,
        iconSize: [0, 0],
      });
      const marker = L.marker([l.latitude, l.longitude], { icon, title: l.title, riseOnHover: true, keyboard: true });
      if (!single) {
        marker.bindPopup(popupHtml(l), { closeButton: true, offset: [0, -30], autoPanPadding: [40, 40] });
        marker.on("mouseover", () => callbacks.current.onHover?.(l.id));
        marker.on("mouseout", () => callbacks.current.onHover?.(null));
        marker.on("popupopen", () => (ignoreMovesUntil.current = Date.now() + 600));
      }
      marker.addTo(layer);
      markersRef.current.set(l.id, marker);
    }
  }

  function fit() {
    const map = mapRef.current;
    const L = LRef.current;
    if (!map || !L || !listings.length) return;
    if (!containerRef.current?.offsetWidth) {
      pendingFit.current = true;
      return;
    }
    pendingFit.current = false;
    ignoreMovesUntil.current = Date.now() + 1400;
    if (listings.length === 1) {
      map.setView([listings[0].latitude, listings[0].longitude], single ? 15 : 13, { animate: true });
    } else {
      const bounds = L.latLngBounds(listings.map((l) => [l.latitude, l.longitude] as [number, number]));
      map.flyToBounds(bounds, { padding: [60, 60], maxZoom: 14, duration: 0.9 });
    }
  }

  // Résultats modifiés → nouveaux marqueurs
  useEffect(() => {
    renderMarkers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listings]);

  // Nouvelle recherche → recadrage
  useEffect(() => {
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  // Survol d'une carte de la liste → mise en évidence du marqueur
  useEffect(() => {
    markersRef.current.forEach((marker, id) => {
      const el = marker.getElement();
      if (!el) return;
      const active = id === activeId;
      el.classList.toggle("is-active", active);
      marker.setZIndexOffset(active ? 1000 : 0);
    });
  }, [activeId, listings]);

  return <div ref={containerRef} className={className} role="region" aria-label="Carte des biens" />;
}
