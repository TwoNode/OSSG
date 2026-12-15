/**
 * Whether typed coordinates describe the shape a Surfboard plan already holds.
 * Surfboard keeps a GeoJSON polygon (longitude and latitude) and, often, no
 * easting and northing, so an application asks for them and this compares the
 * two. Pure.
 */
import type { LonLat } from "./cases";

/** How far a typed corner may lie from the nearest stored vertex. Surfboard's own conversion differs from ours by metres. */
export const SHAPE_TOLERANCE_METRES = 30;

const parse = (value: unknown): unknown => {
  let current = value;
  for (let i = 0; i < 2 && typeof current === "string"; i++) {
    try {
      current = JSON.parse(current);
    } catch {
      return null;
    }
  }
  return current;
};

const isPosition = (p: unknown): p is LonLat =>
  Array.isArray(p) &&
  p.length >= 2 &&
  typeof p[0] === "number" &&
  typeof p[1] === "number";

/**
 * The outer ring of a stored geometry, closing point dropped, or null when it is
 * not one polygon (a MultiPolygon of several parcels is not read yet).
 */
export function polygonVertices(geometry: unknown): LonLat[] | null {
  let g = parse(geometry) as {
    type?: string;
    coordinates?: unknown;
    geometry?: unknown;
  } | null;
  if (g?.type === "Feature") g = parse(g.geometry) as typeof g;
  let ring: unknown;
  if (g?.type === "Polygon" && Array.isArray(g.coordinates)) {
    ring = g.coordinates[0];
  } else if (
    g?.type === "MultiPolygon" &&
    Array.isArray(g.coordinates) &&
    g.coordinates.length === 1
  ) {
    ring = (g.coordinates[0] as unknown[])?.[0];
  }
  if (!Array.isArray(ring) || !ring.every(isPosition)) return null;
  const points = ring.map((p) => [p[0], p[1]] as LonLat);
  const [first] = points;
  const last = points[points.length - 1];
  return points.length > 1 && first[0] === last[0] && first[1] === last[1]
    ? points.slice(0, -1)
    : points;
}

/** Great-circle distance in metres. */
export function metresBetween(a: LonLat, b: LonLat): number {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** What is wrong with these corners against the stored shape; null when they match. */
export function shapeProblem(
  corners: LonLat[],
  stored: LonLat[],
  toleranceMetres = SHAPE_TOLERANCE_METRES
): string | null {
  const nearest = (from: LonLat, among: LonLat[]) =>
    Math.min(...among.map((p) => metresBetween(from, p)));
  const stray = corners.findIndex((c) => nearest(c, stored) > toleranceMetres);
  if (stray >= 0) {
    return `Corner ${stray + 1} is more than ${toleranceMetres} m from the plan's shape. Check the coordinates and the coordinate system.`;
  }
  const missing = stored.findIndex(
    (v) => nearest(v, corners) > toleranceMetres
  );
  if (missing >= 0) {
    return `The plan has a corner that none of the coordinates is near (corner ${missing + 1} of its shape).`;
  }
  return null;
}

/**
 * The plan's own pillars as pasted coordinates ("easting,northing" lines), in
 * the order Surfboard numbered them, or null when any pillar lacks a number
 * for either. A plan saved without original coordinates is entered again.
 */
export function pillarCoordinates(pillars: unknown): string | null {
  const list = parse(pillars);
  if (!Array.isArray(list) || list.length < 3) return null;
  const items = list as {
    easting?: unknown;
    northing?: unknown;
    pointIndex?: unknown;
  }[];
  if (
    !items.every(
      (p) =>
        p &&
        typeof p.easting === "number" &&
        typeof p.northing === "number" &&
        Number.isFinite(p.easting) &&
        Number.isFinite(p.northing)
    )
  ) {
    return null;
  }
  const ordered = items.every((p) => typeof p.pointIndex === "number")
    ? [...items].sort((a, b) => Number(a.pointIndex) - Number(b.pointIndex))
    : items;
  return [
    "easting,northing",
    ...ordered.map((p) => `${p.easting},${p.northing}`),
  ].join("\n");
}
