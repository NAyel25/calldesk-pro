"use client";
import { useEffect, useRef } from "react";
import type * as Leaflet from "leaflet";
import { MAP_ATTRIBUTION, MAP_TILE_URL } from "@/lib/env";

/** Carte de positionnement : clic ou glisser-déposer du repère pour fixer les coordonnées. */
export function LocationPicker({
  lat,
  lng,
  onChange,
  className,
}: {
  lat: number | null;
  lng: number | null;
  onChange: (lat: number, lng: number) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const markerRef = useRef<Leaflet.Marker | null>(null);
  const LRef = useRef<typeof Leaflet | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  function placeMarker(la: number, ln: number, recenter: boolean) {
    const L = LRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    if (!markerRef.current) {
      const icon = L.divIcon({ className: "price-marker is-active", html: "<span>Ici</span>", iconSize: [0, 0] });
      markerRef.current = L.marker([la, ln], { draggable: true, icon, keyboard: true, title: "Position du bien (déplaçable)" }).addTo(map);
      markerRef.current.on("dragend", () => {
        const p = markerRef.current!.getLatLng();
        onChangeRef.current(+p.lat.toFixed(6), +p.lng.toFixed(6));
      });
    } else {
      markerRef.current.setLatLng([la, ln]);
    }
    if (recenter) map.setView([la, ln], Math.max(map.getZoom(), 15));
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !ref.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(ref.current, { scrollWheelZoom: false }).setView([46.6, 2.4], 5);
      L.tileLayer(MAP_TILE_URL, { attribution: MAP_ATTRIBUTION, subdomains: "abcd", maxZoom: 19 }).addTo(map);
      map.on("click", (e: Leaflet.LeafletMouseEvent) => {
        const la = +e.latlng.lat.toFixed(6);
        const ln = +e.latlng.lng.toFixed(6);
        placeMarker(la, ln, false);
        onChangeRef.current(la, ln);
      });
      mapRef.current = map;
      if (lat !== null && lng !== null) placeMarker(lat, lng, true);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Coordonnées modifiées de l'extérieur (géocodage)
  useEffect(() => {
    if (lat === null || lng === null || !mapRef.current) return;
    const current = markerRef.current?.getLatLng();
    if (current && Math.abs(current.lat - lat) < 1e-6 && Math.abs(current.lng - lng) < 1e-6) return;
    placeMarker(lat, lng, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lat, lng]);

  return <div ref={ref} className={className} role="application" aria-label="Carte : cliquez pour positionner le bien" />;
}
