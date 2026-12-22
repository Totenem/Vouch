"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { TILE_ATTRIBUTION, TILE_URL } from "./tiles";

const pin = L.divIcon({
  className: "vouch-pin",
  html: `<span style="background:#22C55E;font-size:14px;padding:8px 10px">📍 Your place</span>`,
  iconSize: [0, 0],
});

export type LatLng = { lat: number; lng: number };

/**
 * Plain Leaflet inside effects (not react-leaflet's MapContainer): Next.js keeps routes alive
 * and re-runs effects when they're shown again, so the map must be fully created in setup and
 * destroyed in cleanup. MapContainer keeps a removed map in state and crashes on re-show.
 */
export default function PinPickerInner({ value, onChange }: { value: LatLng; onChange: (p: LatLng) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    valueRef.current = value;
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    const v = valueRef.current;
    const map = L.map(el.current!, { zoomControl: false }).setView([v.lat, v.lng], 14);
    L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION }).addTo(map);
    const marker = L.marker([v.lat, v.lng], { icon: pin, draggable: true }).addTo(map);
    marker.on("dragend", () => {
      const ll = marker.getLatLng();
      onChangeRef.current({ lat: ll.lat, lng: ll.lng });
    });
    map.on("click", (e: L.LeafletMouseEvent) => onChangeRef.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
    mapRef.current = map;
    markerRef.current = marker;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markerRef.current?.setLatLng([value.lat, value.lng]);
    if (!map.getBounds().pad(-0.2).contains([value.lat, value.lng])) {
      map.flyTo([value.lat, value.lng], Math.max(map.getZoom(), 15), { duration: 0.5 });
    }
  }, [value.lat, value.lng]);

  return (
    <div
      ref={el}
      className="h-full w-full"
      data-testid="pin-map"
      data-lat={value.lat.toFixed(4)}
      data-lng={value.lng.toFixed(4)}
    />
  );
}
