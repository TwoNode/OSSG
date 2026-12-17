import { describe, expect, it } from "vitest";
import { utmToLonLat } from "@/ossg/host/geo";
import { shiftShape } from "../imagery";

/** Metres between two longitude/latitude points (haversine). */
function metres(a: [number, number], b: [number, number]) {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_008.8 * Math.asin(Math.sqrt(h));
}

const corners = [
  [540000, 720000],
  [540020, 720000],
  [540020, 720030],
  [540000, 720030],
].map(([e, n]) => utmToLonLat(e, n, "EPSG:26331"));

const shape = {
  id: "p1",
  color: "#000",
  ring: [...corners, corners[0]] as [number, number][],
  pillars: corners.map((at, i) => ({ label: `P${i}`, at })),
};

describe("shiftShape", () => {
  it("moves every corner about 7.6 m, east and south, as Surfboard does for Lagos", () => {
    const moved = shiftShape(shape);
    for (let i = 0; i < shape.ring.length; i++) {
      expect(metres(shape.ring[i], moved.ring[i])).toBeCloseTo(7.636, 1);
      expect(moved.ring[i][0]).toBeGreaterThan(shape.ring[i][0]); // east
      expect(moved.ring[i][1]).toBeLessThan(shape.ring[i][1]); // south
    }
  });

  it("lands where Surfboard's shift of the metres puts it", () => {
    const moved = shiftShape(shape);
    const expected = utmToLonLat(540000 + 3.051, 720000 - 6.999, "EPSG:26331");
    expect(metres(moved.ring[0], expected)).toBeLessThan(0.05);
  });

  it("keeps a closed ring closed, and the shape of the parcel", () => {
    const moved = shiftShape(shape);
    expect(moved.ring[moved.ring.length - 1]).toEqual(moved.ring[0]);
    // Moved as a whole: the side between two corners is as long as before.
    expect(metres(moved.ring[0], moved.ring[1])).toBeCloseTo(
      metres(shape.ring[0], shape.ring[1]),
      2
    );
  });

  it("moves the pillars with the corners", () => {
    const moved = shiftShape(shape);
    moved.pillars!.forEach((pillar, i) => {
      expect(pillar.label).toBe(`P${i}`);
      expect(pillar.at).toEqual(moved.ring[i]);
    });
  });

  it("leaves the shape it was given as it was, and other fields alone", () => {
    const before = JSON.stringify(shape);
    const moved = shiftShape({ ...shape, label: "L", outline: true });
    expect(JSON.stringify(shape)).toBe(before);
    expect(moved).toMatchObject({
      id: "p1",
      color: "#000",
      label: "L",
      outline: true,
    });
  });

  it("copes with a shape that has no pillars", () => {
    const { pillars: _unused, ...bare } = shape;
    expect((shiftShape(bare) as { pillars?: unknown }).pillars).toBeUndefined();
  });
});
