import { describe, expect, it } from "vitest";
import { traverseDrawing } from "@/ossg/web/components/regularization/traverseShape";
import { sentText } from "@/ossg/web/components/regularization/sendText";

const leg = (from: string, to: string) => ({
  from,
  to,
  bearing: 0,
  distance: 0,
  writtenBearing: 0,
  writtenDistance: 0,
  accepted: true,
  confidence: 100,
});

const square = {
  corners: [
    { label: "A", easting: 100, northing: 100 },
    { label: "B", easting: 120, northing: 100 },
    { label: "C", easting: 120, northing: 130 },
    { label: "D", easting: 100, northing: 130 },
  ],
  legs: [leg("A", "B"), leg("B", "C"), leg("C", "D"), leg("D", "A")],
};

describe("traverseDrawing", () => {
  it("draws north upwards, fitted inside the box, without stretching", () => {
    const drawing = traverseDrawing(square, 320, 200, 28)!;
    const [a, b, c] = drawing.corners;
    expect(b.x).toBeGreaterThan(a.x);
    expect(c.y).toBeLessThan(b.y);
    // 20 m wide, 30 m high: the same scale both ways.
    expect((b.x - a.x) / 20).toBeCloseTo((b.y - c.y) / 30, 6);
    for (const p of drawing.corners) {
      expect(p.x).toBeGreaterThanOrEqual(28 - 1e-9);
      expect(p.x).toBeLessThanOrEqual(320 - 28 + 1e-9);
      expect(p.y).toBeGreaterThanOrEqual(28 - 1e-9);
      expect(p.y).toBeLessThanOrEqual(200 - 28 + 1e-9);
    }
  });

  it("runs each leg between its two corners, and none for a corner it does not know", () => {
    const drawing = traverseDrawing(
      { ...square, legs: [leg("A", "B"), leg("B", "Z")] },
      320,
      200
    )!;
    const [a, b] = drawing.corners;
    expect(drawing.segments[0]).toEqual({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    expect(drawing.segments[1]).toBeNull();
  });

  it("draws nothing for fewer than three corners, and copes with one point repeated", () => {
    expect(
      traverseDrawing({ corners: square.corners.slice(0, 2), legs: [] })
    ).toBeNull();
    const flat = traverseDrawing({
      corners: [
        { label: "A", easting: 5, northing: 5 },
        { label: "B", easting: 5, northing: 5 },
        { label: "C", easting: 5, northing: 5 },
      ],
      legs: [],
    })!;
    expect(
      flat.corners.every((c) => Number.isFinite(c.x) && Number.isFinite(c.y))
    ).toBe(true);
  });
});

describe("sentText", () => {
  it("says where the plan went, and when nobody is there yet", () => {
    expect(sentText("EXAMINATION", false)).toBe("Sent to examination.");
    expect(sentText("DIRECTOR_CADASTRAL", false)).toBe(
      "Sent to the Director Cadastral."
    );
    expect(sentText("SURVEYOR_GENERAL", true)).toBe(
      "Sent to the Surveyor General. Nobody is assigned there yet; the Super Admin has been told."
    );
  });
});
