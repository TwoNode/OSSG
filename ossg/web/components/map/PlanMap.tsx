"use client";

/** Parcels on a street map. Coordinates are longitude and latitude. */
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";

export type MapShape = {
  id: string;
  /** Closed: the last point repeats the first. */
  ring: [number, number][];
  color: string;
  /** Drawn as a line with no fill. */
  outline?: boolean;
  /** Written on the parcel when zoomed in. */
  label?: string;
  /** Written on the corners when zoomed in further. */
  pillars?: { label: string; at: [number, number] }[];
  /** Shown when the parcel is pressed. */
  popup?: { title: string; detail: string; href: string; action: string };
};

const LABEL_ZOOM = 15;
const PILLAR_ZOOM = 17;

const STREETS: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    streets: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [{ id: "streets", type: "raster", source: "streets" }],
};

const collection = (shapes: MapShape[]) => ({
  type: "FeatureCollection" as const,
  features: shapes.map((s) => ({
    type: "Feature" as const,
    properties: { id: s.id, color: s.color, fill: s.outline ? 0 : 0.3 },
    geometry: { type: "Polygon" as const, coordinates: [s.ring] },
  })),
});

export function PlanMap({
  shapes,
  visible = true,
  label,
  className = "h-72",
}: {
  shapes: MapShape[];
  /** Whether the parcels are drawn; the map stays either way. */
  visible?: boolean;
  label: string;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map>();

  useEffect(() => {
    const created = new maplibregl.Map({
      container: box.current!,
      style: STREETS,
      center: [3.38, 6.55],
      zoom: 9,
      attributionControl: { compact: true },
    });
    created.addControl(new maplibregl.NavigationControl(), "top-right");
    created.on("load", () => {
      created.addSource("shapes", { type: "geojson", data: collection([]) });
      created.addLayer({
        id: "fill",
        type: "fill",
        source: "shapes",
        paint: {
          "fill-color": ["get", "color"],
          "fill-opacity": ["get", "fill"],
        },
      });
      created.addLayer({
        id: "edge",
        type: "line",
        source: "shapes",
        paint: { "line-color": ["get", "color"], "line-width": 2 },
      });
      setMap(created);
    });
    return () => {
      setMap(undefined);
      created.remove();
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    (map.getSource("shapes") as maplibregl.GeoJSONSource).setData(
      collection(visible ? shapes : [])
    );
  }, [map, shapes, visible]);

  // Labels are page elements, so only those in view are made.
  useEffect(() => {
    if (!map || !visible) return;
    let markers: maplibregl.Marker[] = [];
    const add = (
      at: [number, number],
      text: string,
      anchor: maplibregl.PositionAnchor
    ) => {
      const element = document.createElement("span");
      element.textContent = text;
      element.className =
        "pointer-events-none whitespace-pre rounded bg-white/90 px-1 text-center text-[11px] font-semibold leading-tight text-gray-900 shadow";
      const marker = new maplibregl.Marker({ element, anchor })
        .setLngLat(at)
        .addTo(map);
      // A label that would sit on another is left for a closer zoom.
      const box = element.getBoundingClientRect();
      const covered = taken.some(
        (other) =>
          box.left < other.right &&
          box.right > other.left &&
          box.top < other.bottom &&
          box.bottom > other.top
      );
      if (covered) return marker.remove();
      taken.push(box);
      markers.push(marker);
    };
    let taken: DOMRect[] = [];
    const draw = () => {
      markers.forEach((m) => m.remove());
      markers = [];
      taken = [];
      const zoom = map.getZoom();
      if (zoom < LABEL_ZOOM) return;
      const view = map.getBounds();
      // Plan labels first, so they win the room over pillar numbers.
      for (const shape of shapes) {
        const corners = shape.ring.slice(0, -1);
        const middle: [number, number] = [
          corners.reduce((sum, p) => sum + p[0], 0) / corners.length,
          corners.reduce((sum, p) => sum + p[1], 0) / corners.length,
        ];
        if (shape.label && view.contains(middle)) {
          add(middle, shape.label, "center");
        }
      }
      if (zoom < PILLAR_ZOOM) return;
      // Neighbouring plans share pillars: each is written once.
      const written = new Set<string>();
      for (const shape of shapes) {
        for (const pillar of shape.pillars ?? []) {
          if (written.has(pillar.label) || !view.contains(pillar.at)) continue;
          written.add(pillar.label);
          add(pillar.at, pillar.label, "bottom");
        }
      }
    };
    draw();
    map.on("moveend", draw);
    return () => {
      map.off("moveend", draw);
      markers.forEach((m) => m.remove());
    };
  }, [map, shapes, visible]);

  useEffect(() => {
    if (!map) return;
    const open = (event: maplibregl.MapLayerMouseEvent) => {
      const id = event.features?.[0]?.properties.id;
      const popup = shapes.find((s) => s.id === id)?.popup;
      if (!popup) return;
      // Built as elements: names are typed by people.
      const content = document.createElement("div");
      content.className = "space-y-1 text-sm text-gray-900";
      const title = document.createElement("p");
      title.className = "font-semibold";
      title.textContent = popup.title;
      const detail = document.createElement("p");
      detail.textContent = popup.detail;
      const link = document.createElement("a");
      link.className = "font-semibold text-[#0F6B4F] underline";
      link.href = popup.href;
      link.textContent = popup.action;
      content.append(title, detail, link);
      new maplibregl.Popup()
        .setLngLat(event.lngLat)
        .setDOMContent(content)
        .addTo(map);
    };
    // The outline is pressable too: an outlined parcel has no fill to press.
    map.on("click", "fill", open);
    map.on("click", "edge", open);
    return () => {
      map.off("click", "fill", open);
      map.off("click", "edge", open);
    };
  }, [map, shapes]);

  // Framed once per set of shapes, so hiding them leaves the view alone.
  useEffect(() => {
    if (!map || shapes.length === 0) return;
    const bounds = new maplibregl.LngLatBounds();
    shapes.forEach((s) => s.ring.forEach((point) => bounds.extend(point)));
    map.fitBounds(bounds, { padding: 40, maxZoom: 18, animate: false });
  }, [map, shapes]);

  return (
    <div
      ref={box}
      role="region"
      aria-label={label}
      className={`w-full overflow-hidden rounded-md border border-border ${className}`}
    />
  );
}
