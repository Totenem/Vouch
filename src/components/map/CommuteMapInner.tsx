"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { GeoJSON, MapContainer, Marker, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { FeatureCollection } from "geojson";
import { CALAMBA_CENTER, ZONE_META, type Destination, type Listing, type Traffic, type Zone } from "@/lib/types";

const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ZONE_ORDER: Zone[] = ["red", "orange", "green"]; // draw red first so green sits on top

export type CommuteMapProps = {
  destination: Destination;
  traffic: Traffic;
  listings: Listing[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
};

function priceShort(n: number) {
  return n >= 1000 ? `₱${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k` : `₱${n}`;
}

function pinIcon(l: Listing, selected: boolean) {
  const color = l.available_slots === 0 ? "#9CA3AF" : ZONE_META[l.zone ?? "red"].color;
  return L.divIcon({
    className: `vouch-pin${selected ? " is-selected" : ""}`,
    html: `<span style="background:${color}">${priceShort(l.price_monthly)}</span>`,
    iconSize: [0, 0],
  });
}

const destIcon = L.divIcon({
  className: "vouch-pin",
  html: `<span style="background:#111827">★ Destination</span>`,
  iconSize: [0, 0],
});

function FlyTo({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo([lat, lng], map.getZoom(), { duration: 0.5 });
  }, [lat, lng, map]);
  return null;
}

export default function CommuteMapInner({ destination, traffic, listings, selectedId, onSelect }: CommuteMapProps) {
  const key = `${destination.id}-${traffic}`;
  const [zones, setZones] = useState<{ key: string; data: FeatureCollection } | null>(null);
  const [zoneError, setZoneError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/zones/${key}.geojson`)
      .then((r) => {
        if (!r.ok) throw new Error(`zones ${key} HTTP ${r.status}`);
        return r.json();
      })
      .then((data: FeatureCollection) => {
        if (!cancelled) {
          setZones({ key, data });
          setZoneError(null);
        }
      })
      .catch((err) => {
        console.error("[VOUCH-MAP-001]", err);
        if (!cancelled) setZoneError("Couldn't load commute zones (VOUCH-MAP-001)");
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  const orderedZones = useMemo(() => {
    if (!zones) return [];
    return ZONE_ORDER.map((z) => zones.data.features.find((f) => f.properties?.zone === z)).filter(Boolean);
  }, [zones]);

  const selected = listings.find((l) => l.id === selectedId);

  return (
    <div className="relative h-full w-full" data-testid="commute-map" data-zones={zones?.key ?? ""}>
      <MapContainer
        center={[CALAMBA_CENTER.lat, CALAMBA_CENTER.lng]}
        zoom={12}
        zoomControl={false}
        className="h-full w-full"
        attributionControl
      >
        <TileLayer
          url={TILE_URL}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        {orderedZones.map((f) => {
          const z = f!.properties!.zone as Zone;
          return (
            <GeoJSON
              key={`${zones!.key}-${z}`}
              data={f!}
              style={{
                className: `zone-layer zone-${z}`,
                color: ZONE_META[z].color,
                weight: 1.5,
                fillColor: ZONE_META[z].color,
                fillOpacity: z === "red" ? 0.12 : 0.2,
              }}
            />
          );
        })}
        <Marker position={[destination.lat, destination.lng]} icon={destIcon} interactive={false} />
        {listings.map((l) => (
          <Marker
            key={l.id}
            position={[l.lat, l.lng]}
            icon={pinIcon(l, l.id === selectedId)}
            eventHandlers={{ click: () => onSelect?.(l.id) }}
          >
            <Tooltip direction="top" offset={[0, -28]}>
              {l.title}
            </Tooltip>
          </Marker>
        ))}
        {selected && <FlyTo lat={selected.lat} lng={selected.lng} />}
      </MapContainer>
      {zoneError && (
        <p className="absolute inset-x-3 top-3 z-[500] rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {zoneError}
        </p>
      )}
    </div>
  );
}
