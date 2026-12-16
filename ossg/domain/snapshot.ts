/**
 * A still picture of a parcel on Web Mercator map tiles: which tiles make it up
 * and where the corners fall in it. Pure; the tiles themselves are fetched by
 * whoever draws the picture.
 */
import type { LonLat } from "./cases";

/** The picture's size in tile pixels. */
export const SNAPSHOT = { width: 768, height: 480 };

const TILE = 256;
/** Google has imagery this close across Lagos. */
const MAX_ZOOM = 20;
/** The most of the picture a parcel may fill, so its surroundings show. */
const FILL = 0.65;

export type SnapshotTile = {
  x: number;
  y: number;
  z: number;
  /** Where the tile's top left corner sits in the picture. */
  left: number;
  top: number;
};

export type Snapshot = {
  zoom: number;
  tiles: SnapshotTile[];
  /** The corners, in picture pixels, in the order given. */
  corners: [number, number][];
};

/** Pixels from the top left of the whole world at a zoom level. */
function worldPixel([lon, lat]: LonLat, zoom: number): [number, number] {
  const size = TILE * 2 ** zoom;
  const sine = Math.sin((lat * Math.PI) / 180);
  return [
    ((lon + 180) / 360) * size,
    (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * size,
  ];
}

const span = (values: number[]) => {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return { size: max - min, middle: (min + max) / 2 };
};

/** The closest view that holds the whole parcel, centred on it. */
export function snapshot(ring: LonLat[]): Snapshot {
  const { width, height } = SNAPSHOT;
  let zoom = MAX_ZOOM + 1;
  let points: [number, number][];
  let across: ReturnType<typeof span>;
  let down: ReturnType<typeof span>;
  do {
    zoom -= 1;
    points = ring.map((point) => worldPixel(point, zoom));
    across = span(points.map((p) => p[0]));
    down = span(points.map((p) => p[1]));
  } while (
    zoom > 0 &&
    (across.size > width * FILL || down.size > height * FILL)
  );

  const left = Math.round(across.middle - width / 2);
  const top = Math.round(down.middle - height / 2);
  const tiles: SnapshotTile[] = [];
  for (let y = Math.floor(top / TILE); y * TILE < top + height; y++) {
    for (let x = Math.floor(left / TILE); x * TILE < left + width; x++) {
      tiles.push({
        x,
        y,
        z: zoom,
        left: x * TILE - left,
        top: y * TILE - top,
      });
    }
  }
  return {
    zoom,
    tiles,
    corners: points.map(([x, y]) => [x - left, y - top]),
  };
}
