import { describe, expect, it } from "vitest";
import type { LonLat } from "../cases";
import { SNAPSHOT, snapshot } from "../snapshot";

/** A rectangle in Lagos, `size` degrees wide and half as tall. */
const parcel = (size: number): LonLat[] => [
  [3.35, 6.6],
  [3.35 + size, 6.6],
  [3.35 + size, 6.6 + size / 2],
  [3.35, 6.6 + size / 2],
];

describe("snapshot", () => {
  it("centres a small parcel at the closest zoom", () => {
    const { zoom, corners } = snapshot(parcel(0.0002));
    expect(zoom).toBe(20);
    const xs = corners.map((c) => c[0]);
    const ys = corners.map((c) => c[1]);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(
      SNAPSHOT.width / 2,
      0
    );
    expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(
      SNAPSHOT.height / 2,
      0
    );
    // North is up: the later corners are further north.
    expect(corners[2][1]).toBeLessThan(corners[1][1]);
  });

  it("steps back until a large parcel fits", () => {
    const { zoom, corners } = snapshot(parcel(0.02));
    expect(zoom).toBeLessThan(20);
    for (const [x, y] of corners) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(SNAPSHOT.width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(SNAPSHOT.height);
    }
  });

  it("covers the whole picture with tiles", () => {
    const { tiles, zoom } = snapshot(parcel(0.0002));
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(0);
    expect(Math.min(...tiles.map((t) => t.top))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.left)) + 256).toBeGreaterThanOrEqual(
      SNAPSHOT.width
    );
    expect(Math.max(...tiles.map((t) => t.top)) + 256).toBeGreaterThanOrEqual(
      SNAPSHOT.height
    );
    expect(tiles.every((t) => t.z === zoom)).toBe(true);
  });
});
