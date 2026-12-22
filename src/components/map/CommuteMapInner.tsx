"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef, useState } from "react";
import type { FeatureCollection } from "geojson";
import { CALAMBA_CENTER, ZONE_META, type Destination, type Listing, type Traffic, type Zone } from "@/lib/types";
import { TILE_ATTRIBUTION, TILE_URL } from "./tiles";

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
    html: `<span style="background:${color}">${priceShort(l.price_monthly)}${l.bed_prices?.length ? "+" : ""}</span>`,
    iconSize: [0, 0],
  });
}

const destIcon = L.divIcon({
  className: "vouch-pin",
  html: `<span style="background:#111827">★ Destination</span>`,
  iconSize: [0, 0],
});

/**
 * Plain Leaflet managed in effects (see PinPickerInner for why not react-leaflet's MapContainer).
 * Effects run in declaration order, so the map exists before the layer effects re-draw onto it,
 * including when Next.js re-shows a preserved route.
 */
export default function CommuteMapInner({ destination, traffic, listings, selectedId, onSelect }: CommuteMapProps) {
  const key = `${destination.id}-${traffic}`;
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const zoneLayer = useRef<L.LayerGroup | null>(null);
  const pinLayer = useRef<L.LayerGroup | null>(null);
  const destLayer = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  const [zones, setZones] = useState<{ key: string; data: FeatureCollection } | null>(null);
  const [zoneError, setZoneError] = useState<string | null>(null);

  // 1. Map lifecycle
  useEffect(() => {
    const map = L.map(el.current!, { zoomControl: false }).setView([CALAMBA_CENTER.lat, CALAMBA_CENTER.lng], 12);
    L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION }).addTo(map);
    zoneLayer.current = L.layerGroup().addTo(map);
    destLayer.current = L.layerGroup().addTo(map);
    pinLayer.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = zoneLayer.current = pinLayer.current = destLayer.current = null;
    };
  }, []);

  // 2. Fetch precomputed zones for destination × traffic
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

  // 3. Draw zones
  useEffect(() => {
    const group = zoneLayer.current;
    if (!group || !zones) return;
    group.clearLayers();
    for (const z of ZONE_ORDER) {
      const f = zones.data.features.find((x) => x.properties?.zone === z);
      if (!f) continue;
      L.geoJSON(f, {
        interactive: false,
        style: {
          className: `zone-layer zone-${z}`,
          color: ZONE_META[z].color,
          weight: 1.5,
          fillColor: ZONE_META[z].color,
          fillOpacity: z === "red" ? 0.12 : 0.2,
        },
      }).addTo(group);
    }
  }, [zones]);

  // 4. Destination marker
  useEffect(() => {
    const group = destLayer.current;
    if (!group) return;
    group.clearLayers();
    L.marker([destination.lat, destination.lng], { icon: destIcon, interactive: false, keyboard: false }).addTo(group);
  }, [destination.lat, destination.lng]);

  // 5. Listing pins
  useEffect(() => {
    const group = pinLayer.current;
    if (!group) return;
    group.clearLayers();
    for (const l of listings) {
      L.marker([l.lat, l.lng], { icon: pinIcon(l, l.id === selectedId), title: l.title, zIndexOffset: l.id === selectedId ? 1000 : 0 })
        .on("click", () => onSelectRef.current?.(l.id))
        .addTo(group);
    }
  }, [listings, selectedId]);

  // 6. Fly to the selected listing
  useEffect(() => {
    const map = mapRef.current;
    const sel = listings.find((l) => l.id === selectedId);
    if (map && sel) map.flyTo([sel.lat, sel.lng], map.getZoom(), { duration: 0.5 });
    // only when the selection changes, not on every result refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return (
    <div className="relative h-full w-full" data-testid="commute-map" data-zones={zones?.key === key ? key : ""}>
      <div ref={el} className="h-full w-full" />
      {zoneError && (
        <p className="absolute inset-x-3 top-3 z-[500] rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {zoneError}
        </p>
      )}
    </div>
  );
}
