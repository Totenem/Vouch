"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const pin = L.divIcon({
  className: "vouch-pin",
  html: `<span style="background:#22C55E;font-size:14px;padding:8px 10px">📍 Your place</span>`,
  iconSize: [0, 0],
});

export type LatLng = { lat: number; lng: number };

function ClickToMove({ onChange }: { onChange: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onChange({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function Recenter({ value }: { value: LatLng }) {
  const map = useMap();
  useEffect(() => {
    if (!map.getBounds().pad(-0.2).contains([value.lat, value.lng])) {
      map.flyTo([value.lat, value.lng], Math.max(map.getZoom(), 15), { duration: 0.5 });
    }
  }, [value, map]);
  return null;
}

export default function PinPickerInner({ value, onChange }: { value: LatLng; onChange: (p: LatLng) => void }) {
  const handlers = useMemo(
    () => ({
      dragend(e: L.DragEndEvent) {
        const ll = (e.target as L.Marker).getLatLng();
        onChange({ lat: ll.lat, lng: ll.lng });
      },
    }),
    [onChange],
  );

  return (
    <div className="h-full w-full" data-testid="pin-map" data-lat={value.lat.toFixed(4)} data-lng={value.lng.toFixed(4)}>
      <MapContainer center={[value.lat, value.lng]} zoom={14} className="h-full w-full" zoomControl={false}>
        <TileLayer
          url={TILE_URL}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        <Marker position={[value.lat, value.lng]} icon={pin} draggable eventHandlers={handlers} />
        <ClickToMove onChange={onChange} />
        <Recenter value={value} />
      </MapContainer>
    </div>
  );
}
