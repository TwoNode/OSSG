import { describe, expect, it } from "vitest";
import { matchCorners, openRing, withinTolerance } from "../matching";

const t = { easting: 0.25, northing: 0.25 };
const at = (easting: number, northing: number) => ({ easting, northing });

describe("withinTolerance", () => {
  it("includes the limit and nothing past it", () => {
    // 543210.35 - 543210.1 is not exactly 0.25 in floating point.
    expect(
      withinTolerance(at(543210.1, 720000), at(543210.35, 720000), t)
    ).toBe(true);
    expect(
      withinTolerance(at(543210.1, 720000), at(543210.351, 720000), t)
    ).toBe(false);
  });

  it("checks easting and northing separately", () => {
    expect(withinTolerance(at(0, 0), at(0.25, 0.25), t)).toBe(true);
    expect(withinTolerance(at(0, 0), at(0.1, 0.3), t)).toBe(false);
    expect(
      withinTolerance(at(0, 0), at(0.1, 0.3), { easting: 0.1, northing: 0.5 })
    ).toBe(true);
  });
});

describe("openRing", () => {
  it("drops a closing point equal to the first", () => {
    const ring = [at(1, 1), at(2, 1), at(2, 2), at(1, 1)];
    expect(openRing(ring)).toHaveLength(3);
    expect(openRing(ring.slice(0, 3))).toHaveLength(3);
    expect(openRing([at(1, 1)])).toHaveLength(1);
  });
});

describe("matchCorners", () => {
  const registered = [
    { id: "a", ...at(100, 100) },
    { id: "b", ...at(200, 100) },
    { id: "c", ...at(200.4, 100) },
  ];

  it("reuses a registered pillar and numbers the rest", () => {
    const result = matchCorners(
      [at(100.1, 99.9), at(300, 300), at(400, 400)],
      registered,
      t
    );
    expect(result.corners).toEqual([
      { kind: "registered", pillarId: "a" },
      { kind: "new", slot: 0 },
      { kind: "new", slot: 1 },
    ]);
    expect(result.newPoints).toEqual([at(300, 300), at(400, 400)]);
    expect(result.shared).toEqual([]);
  });

  it("gives two corners of one plan the same pillar, and says so", () => {
    const result = matchCorners(
      [
        at(300, 300),
        at(400, 400),
        at(300.2, 300),
        at(100, 100),
        at(100.2, 100),
      ],
      registered,
      t
    );
    expect(result.newPoints).toHaveLength(2);
    expect(result.shared).toEqual([
      [0, 2],
      [3, 4],
    ]);
  });

  it("asks an officer when several registered pillars match", () => {
    const corner = [at(200.2, 100)];
    expect(matchCorners(corner, registered, t).corners[0]).toEqual({
      kind: "ambiguous",
      candidates: ["b", "c"],
    });
    expect(matchCorners(corner, registered, t, { 0: "c" }).corners[0]).toEqual({
      kind: "registered",
      pillarId: "c",
    });
    // A pick that is not one of the matches is ignored.
    expect(
      matchCorners(corner, registered, t, { 0: "a" }).corners[0].kind
    ).toBe("ambiguous");
  });
});
