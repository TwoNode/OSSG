"use client";

/**
 * Parcels on a map, drawn the way Surfboard's map viewer draws them: on Google
 * Roadmap, Satellite, Hybrid or Terrain (or OpenStreetMap), moved by the Lagos
 * shift so they sit on the ground, with a search over the plans and over places.
 * Coordinates in are longitude and latitude, as stored; the shift is applied here,
 * once, so no screen has to remember it (ossg/docs/map-viewer.md).
 */
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BASEMAPS,
  DEFAULT_BASEMAP,
  type BasemapId,
  type Place,
} from "@/ossg/domain/mapView";
import { BasemapPicker } from "./BasemapPicker";
import { shiftShape } from "./imagery";
import { MapSearch } from "./MapSearch";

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
  /**
   * Shown when the parcel is pressed. Without a link, the officer may see the
   * parcel but not open what it belongs to.
   */
  popup?: { title: string; detail: string; href?: string; action?: string };
};

const LABEL_ZOOM = 15;
const PILLAR_ZOOM = 17;
/** How close a plan or place is brought when it is chosen in the search. */
const PLACE_ZOOM = 16;
const PLAN_MAX_ZOOM = 19;

const styleFor = (basemap: BasemapId): maplibregl.StyleSpecification => ({
  version: 8,
  sources: Object.fromEntries(
    BASEMAPS.map((b) => [
      b.id,
      {
        type: "raster" as const,
        tiles: [b.tiles],
        tileSize: 256,
        maxzoom: b.maxzoom,
        attribution: b.attribution,
      },
    ])
  ),
  // One layer for each, only the chosen one showing; a hidden one fetches nothing.
  layers: BASEMAPS.map((b) => ({
    id: `base-${b.id}`,
    type: "raster" as const,
    source: b.id,
    layout: { visibility: b.id === basemap ? "visible" : "none" },
  })),
});

const collection = (shapes: MapShape[]) => ({
  type: "FeatureCollection" as const,
  features: shapes.map((s) => ({
    type: "Feature" as const,
    properties: { id: s.id, color: s.color, fill: s.outline ? 0 : 0.3 },
    geometry: { type: "Polygon" as const, coordinates: [s.ring] },
  })),
});

const glowing = (ids: string[]): maplibregl.FilterSpecification => [
  "in",
  ["get", "id"],
  ["literal", ids],
];

const middleOf = (shape: MapShape): [number, number] => {
  const corners = shape.ring.slice(0, -1);
  return [
    corners.reduce((sum, p) => sum + p[0], 0) / corners.length,
    corners.reduce((sum, p) => sum + p[1], 0) / corners.length,
  ];
};

export function PlanMap({
  shapes,
  visible = true,
  label,
  className = "h-72",
  viewer = false,
  focusId,
}: {
  /** As stored: the shift is applied here. */
  shapes: MapShape[];
  /** Whether the parcels are drawn; the map stays either way. */
  visible?: boolean;
  label: string;
  className?: string;
  /** The full map viewer: search over plans and places, and full screen. */
  viewer?: boolean;
  /** A plan to go to and open when the map first shows it (from a list's "View on map"). */
  focusId?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const popup = useRef<maplibregl.Popup | undefined>(undefined);
  const [map, setMap] = useState<maplibregl.Map>();
  const [basemap, setBasemap] = useState<BasemapId>(DEFAULT_BASEMAP);
  const [glow, setGlow] = useState<string[]>([]);

  // Where the parcels fall on the imagery.
  const placed = useMemo(() => shapes.map(shiftShape), [shapes]);

  useEffect(() => {
    const created = new maplibregl.Map({
      container: box.current!,
      style: styleFor(DEFAULT_BASEMAP),
      center: [3.38, 6.55],
      zoom: 9,
      attributionControl: { compact: true },
    });
    created.addControl(new maplibregl.NavigationControl(), "top-right");
    if (viewer) {
      // The wrapper goes full screen, not just the map, so the search stays.
      created.addControl(
        new maplibregl.FullscreenControl({ container: wrap.current! }),
        "top-right"
      );
    }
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
      // Under the edge, so a plan's own colour stays; filtered to the plans found.
      created.addLayer({
        id: "glow",
        type: "line",
        source: "shapes",
        filter: glowing([]),
        paint: {
          "line-color": "#FACC15",
          "line-width": 9,
          "line-opacity": 0.85,
          "line-blur": 1,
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
  }, [viewer]);

  useEffect(() => {
    if (!map) return;
    for (const b of BASEMAPS) {
      map.setLayoutProperty(
        `base-${b.id}`,
        "visibility",
        b.id === basemap ? "visible" : "none"
      );
    }
  }, [map, basemap]);

  useEffect(() => {
    if (!map) return;
    (map.getSource("shapes") as maplibregl.GeoJSONSource).setData(
      collection(visible ? placed : [])
    );
  }, [map, placed, visible]);

  useEffect(() => {
    if (map) map.setFilter("glow", glowing(visible ? glow : []));
  }, [map, glow, visible]);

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
      for (const shape of placed) {
        const middle = middleOf(shape);
        if (shape.label && view.contains(middle)) {
          add(middle, shape.label, "center");
        }
      }
      if (zoom < PILLAR_ZOOM) return;
      // Neighbouring plans share pillars: each is written once.
      const written = new Set<string>();
      for (const shape of placed) {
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
  }, [map, placed, visible]);

  const showPopup = useCallback(
    (shape: MapShape, at: maplibregl.LngLatLike) => {
      if (!map || !shape.popup) return;
      // Built as elements: names are typed by people.
      const content = document.createElement("div");
      content.className = "space-y-1 text-sm text-gray-900";
      const title = document.createElement("p");
      title.className = "font-semibold";
      title.textContent = shape.popup.title;
      const detail = document.createElement("p");
      detail.textContent = shape.popup.detail;
      content.append(title, detail);
      if (shape.popup.href && shape.popup.action) {
        const link = document.createElement("a");
        link.className = "font-semibold text-[#0F6B4F] underline";
        link.href = shape.popup.href;
        link.textContent = shape.popup.action;
        content.append(link);
      }
      popup.current?.remove();
      popup.current = new maplibregl.Popup()
        .setLngLat(at)
        .setDOMContent(content)
        .addTo(map);
    },
    [map]
  );

  useEffect(() => {
    if (!map) return;
    const open = (event: maplibregl.MapLayerMouseEvent) => {
      const id = event.features?.[0]?.properties.id;
      const shape = placed.find((s) => s.id === id);
      if (shape) showPopup(shape, event.lngLat);
    };
    // The outline is pressable too: an outlined parcel has no fill to press.
    map.on("click", "fill", open);
    map.on("click", "edge", open);
    return () => {
      map.off("click", "fill", open);
      map.off("click", "edge", open);
    };
  }, [map, placed, showPopup]);

  // Framed once per set of shapes, so hiding them leaves the view alone.
  useEffect(() => {
    if (!map || placed.length === 0) return;
    const bounds = new maplibregl.LngLatBounds();
    placed.forEach((s) => s.ring.forEach((point) => bounds.extend(point)));
    map.fitBounds(bounds, { padding: 40, maxZoom: 18, animate: false });
  }, [map, placed]);

  // The search hands back the plan as stored; the drawn one is its shifted twin.
  const goToPlan = useCallback(
    (found: MapShape) => {
      const shape = placed.find((s) => s.id === found.id);
      if (!map || !shape) return;
      const bounds = new maplibregl.LngLatBounds();
      shape.ring.forEach((point) => bounds.extend(point));
      map.fitBounds(bounds, { padding: 90, maxZoom: PLAN_MAX_ZOOM });
      showPopup(shape, middleOf(shape));
    },
    [map, placed, showPopup]
  );

  // Once, when the plan asked for is on the map: the list's "View on map".
  const focused = useRef<string>(undefined);
  useEffect(() => {
    if (!focusId || focused.current === focusId) return;
    const shape = shapes.find((s) => s.id === focusId);
    if (!map || !shape) return;
    focused.current = focusId;
    goToPlan(shape);
  }, [map, shapes, focusId, goToPlan]);

  const goToPlace = useCallback(
    (place: Place) => {
      // A place is where it really is: it is not shifted.
      map?.flyTo({
        center: [place.lon, place.lat],
        zoom: Math.max(map.getZoom(), PLACE_ZOOM),
      });
    },
    [map]
  );

  return (
    <div
      ref={wrap}
      role="region"
      aria-label={label}
      className={`relative w-full overflow-hidden rounded-md border border-border ${className}`}
    >
      {/* MapLibre's own style makes its container position: relative, so it is sized, not placed. */}
      <div ref={box} className="h-full w-full" />
      {map && viewer && (
        <MapSearch
          shapes={shapes}
          onHighlight={setGlow}
          onPickPlan={goToPlan}
          onPickPlace={goToPlace}
        />
      )}
      {map && <BasemapPicker value={basemap} onChange={setBasemap} />}
    </div>
  );
}
