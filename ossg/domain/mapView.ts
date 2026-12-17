/**
 * What the map viewer offers, as plain data: the basemaps, the search over the
 * plans on a map, and the answers of the place search. No map library here, so
 * it is tested without a browser. Safe to import in the browser.
 */

/**
 * The basemaps, the same ones Surfboard's map viewer has (its tile addresses and
 * its order). Google's tiles are fetched without a Google Maps key, as Surfboard
 * does; see ossg/docs/map-viewer.md for what that means.
 */
export const BASEMAPS = [
  {
    id: "roadmap",
    label: "Google Roadmap",
    tiles: "https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}",
    attribution: "Map data © Google",
    maxzoom: 20,
  },
  {
    id: "satellite",
    label: "Google Satellite",
    tiles: "https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}",
    attribution: "Imagery © Google",
    maxzoom: 20,
  },
  {
    id: "hybrid",
    label: "Google Hybrid",
    tiles: "https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
    attribution: "Imagery © Google",
    maxzoom: 20,
  },
  {
    id: "terrain",
    label: "Google Terrain",
    tiles: "https://mt1.google.com/vt/lyrs=t&x={x}&y={y}&z={z}",
    attribution: "Map data © Google",
    maxzoom: 20,
  },
  {
    id: "osm",
    label: "OpenStreetMap",
    tiles: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "© OpenStreetMap contributors",
    maxzoom: 19,
  },
] as const;

export type BasemapId = (typeof BASEMAPS)[number]["id"];

/** What a map opens on, as Surfboard's does. */
export const DEFAULT_BASEMAP: BasemapId = "roadmap";

/** The most plans the search offers at once. */
export const MOST_SUGGESTIONS = 8;

/** The parts of a drawn plan the search reads. */
export type Searchable = {
  id: string;
  label?: string;
  popup?: { title: string; detail: string };
  pillars?: { label: string }[];
};

const plain = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * The plans a typed word belongs to: a part of the plan number, the name or
 * stage in its popup, or any pillar number. Those whose number begins with the
 * word come first. Nothing is matched for an empty word.
 */
export function planMatches<T extends Searchable>(
  shapes: T[],
  query: string
): T[] {
  const word = plain(query);
  if (!word) return [];
  const ranked: { shape: T; rank: number }[] = [];
  for (const shape of shapes) {
    const title = plain(shape.popup?.title ?? shape.label ?? "");
    const fields = [
      title,
      plain(shape.label ?? ""),
      plain(shape.popup?.detail ?? ""),
      ...(shape.pillars ?? []).map((p) => plain(p.label)),
    ];
    if (!fields.some((field) => field.includes(word))) continue;
    ranked.push({
      shape,
      rank: title === word ? 0 : title.startsWith(word) ? 1 : 2,
    });
  }
  // Array.prototype.sort is stable: plans of one rank keep the map's order.
  return ranked.sort((a, b) => a.rank - b.rank).map((r) => r.shape);
}

/** A place the search found, in the real world's longitude and latitude (never shifted). */
export type Place = { name: string; lat: number; lon: number };

/**
 * The address of the place search. OpenStreetMap's free Nominatim, as Surfboard
 * uses, kept to Nigeria and leaning toward Lagos State, where OSSG works.
 */
export const placeSearchUrl = (query: string) =>
  `https://nominatim.openstreetmap.org/search?format=json&limit=8&countrycodes=ng` +
  `&viewbox=2.69,6.8,4.36,6.37&q=${encodeURIComponent(query.trim())}`;

/** The places in Nominatim's answer; anything that is not a place with a position is dropped. */
export function placesFrom(data: unknown): Place[] {
  if (!Array.isArray(data)) return [];
  const places: Place[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const { display_name, lat, lon } = item as Record<string, unknown>;
    const point = [Number(lat), Number(lon)];
    if (
      typeof display_name !== "string" ||
      point.some((n) => !Number.isFinite(n)) ||
      Math.abs(point[0]) > 90 ||
      Math.abs(point[1]) > 180
    ) {
      continue;
    }
    places.push({ name: display_name, lat: point[0], lon: point[1] });
  }
  return places.slice(0, MOST_SUGGESTIONS);
}
