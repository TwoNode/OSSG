import { describe, expect, it } from "vitest";
import type { LonLat } from "../cases";
import {
  metresBetween,
  pillarCoordinates,
  polygonVertices,
  shapeProblem,
} from "../shapeCheck";

const square: LonLat[] = [
  [3.35, 6.6],
  [3.3502, 6.6],
  [3.3502, 6.6002],
  [3.35, 6.6002],
];
const closed = [...square, square[0]];

describe("polygonVertices", () => {
  it("reads a polygon, a feature, a string and a one-parcel multipolygon", () => {
    const polygon = { type: "Polygon", coordinates: [closed] };
    expect(polygonVertices(polygon)).toEqual(square);
    expect(polygonVertices({ type: "Feature", geometry: polygon })).toEqual(
      square
    );
    expect(polygonVertices(JSON.stringify(polygon))).toEqual(square);
    expect(polygonVertices(JSON.stringify(JSON.stringify(polygon)))).toEqual(
      square
    );
    expect(
      polygonVertices({ type: "MultiPolygon", coordinates: [[closed]] })
    ).toEqual(square);
  });

  it("does not read several parcels or nonsense", () => {
    expect(
      polygonVertices({
        type: "MultiPolygon",
        coordinates: [[closed], [closed]],
      })
    ).toBeNull();
    expect(polygonVertices("not json")).toBeNull();
    expect(polygonVertices(null)).toBeNull();
    expect(polygonVertices({ type: "Point", coordinates: [1, 2] })).toBeNull();
  });
});

describe("metresBetween", () => {
  it("measures about 111 km to a degree of latitude", () => {
    expect(metresBetween([3, 6], [3, 7])).toBeGreaterThan(110_000);
    expect(metresBetween([3, 6], [3, 7])).toBeLessThan(112_000);
    expect(metresBetween([3, 6], [3, 6])).toBe(0);
  });
});

describe("shapeProblem", () => {
  it("accepts the same shape, and one a few metres off", () => {
    expect(shapeProblem(square, square)).toBeNull();
    const shifted = square.map(([x, y]) => [x + 0.00005, y] as LonLat);
    expect(shapeProblem(shifted, square)).toBeNull();
  });

  it("refuses a corner far from the shape", () => {
    const far = [...square.slice(0, 3), [3.36, 6.61] as LonLat];
    expect(shapeProblem(far, square)).toMatch(/Corner 4/);
  });

  it("refuses coordinates that leave a stored corner uncovered", () => {
    // A parcel about 220 m across: dropping a corner leaves it far from the rest.
    const big: LonLat[] = [
      [3.35, 6.6],
      [3.352, 6.6],
      [3.352, 6.602],
      [3.35, 6.602],
    ];
    expect(shapeProblem(big.slice(0, 3), big)).toMatch(
      /none of the coordinates/
    );
  });
});

describe("pillarCoordinates", () => {
  const pillar = (easting: number, northing: number, pointIndex?: number) => ({
    easting,
    northing,
    pointIndex,
    pillarNumber: "X",
  });

  it("writes the pillars as coordinate lines, in pointIndex order", () => {
    const text = pillarCoordinates([
      pillar(2, 2, 2),
      pillar(1, 1, 1),
      pillar(3, 3, 3),
    ]);
    expect(text).toBe("easting,northing\n1,1\n2,2\n3,3");
  });

  it("reads a stored string, and keeps the order when there is no index", () => {
    const text = pillarCoordinates(
      JSON.stringify([pillar(5, 6), pillar(7, 8), pillar(9, 10)])
    );
    expect(text).toBe("easting,northing\n5,6\n7,8\n9,10");
  });

  it("gives nothing when a pillar has no coordinates or there are too few", () => {
    expect(pillarCoordinates([pillar(1, 1), pillar(2, 2)])).toBeNull();
    expect(
      pillarCoordinates([pillar(1, 1), pillar(2, 2), { pillarNumber: "P3" }])
    ).toBeNull();
    expect(pillarCoordinates(null)).toBeNull();
  });
});
