/**
 * Deciding which corners of a plan are pillars that are already numbered
 * (ossg/docs/platform.md "Pillar register"). Coordinates are projected metres in
 * one coordinate system: the original easting and northing, never the shifted
 * ones used to draw Lagos plans on a map.
 */

export type Point = { easting: number; northing: number };
export type Tolerance = { easting: number; northing: number };
export type RegisteredPoint = Point & { id: string };

export type CornerMatch =
  | { kind: "registered"; pillarId: string }
  /** `slot` is the position in `newPoints`: corners that share a slot share a number. */
  | { kind: "new"; slot: number }
  /** Several registered pillars match: an officer has to pick one. */
  | { kind: "ambiguous"; candidates: string[] };

export type MatchResult = {
  corners: CornerMatch[];
  /** One point for each new pillar. */
  newPoints: Point[];
  /** Groups of corners (by position) that came out as the same pillar. */
  shared: number[][];
};

/** Compared in whole millimetres, so 0.25 m apart is inside a 0.25 m tolerance. */
const millimetres = (metres: number) => Math.round(metres * 1000);

export function withinTolerance(a: Point, b: Point, t: Tolerance): boolean {
  return (
    millimetres(Math.abs(a.easting - b.easting)) <= millimetres(t.easting) &&
    millimetres(Math.abs(a.northing - b.northing)) <= millimetres(t.northing)
  );
}

/** A closing point equal to the first is the same corner, not another one. */
export function openRing<T extends Point>(corners: T[]): T[] {
  const first = corners[0];
  const last = corners[corners.length - 1];
  return corners.length > 1 &&
    first.easting === last.easting &&
    first.northing === last.northing
    ? corners.slice(0, -1)
    : corners;
}

export function matchCorners(
  corners: Point[],
  registered: RegisteredPoint[],
  tolerance: Tolerance,
  /** The officer's choice for an ambiguous corner, by the corner's position. */
  picks: Record<number, string> = {}
): MatchResult {
  const newPoints: Point[] = [];

  const matches = corners.map((corner, i): CornerMatch => {
    const candidates = registered
      .filter((p) => withinTolerance(corner, p, tolerance))
      .map((p) => p.id);

    if (candidates.length === 1) {
      return { kind: "registered", pillarId: candidates[0] };
    }
    if (candidates.length > 1) {
      return candidates.includes(picks[i])
        ? { kind: "registered", pillarId: picks[i] }
        : { kind: "ambiguous", candidates };
    }

    const earlier = newPoints.findIndex((p) =>
      withinTolerance(corner, p, tolerance)
    );
    if (earlier >= 0) return { kind: "new", slot: earlier };
    newPoints.push({ easting: corner.easting, northing: corner.northing });
    return { kind: "new", slot: newPoints.length - 1 };
  });

  const groups = new Map<string, number[]>();
  matches.forEach((match, i) => {
    if (match.kind === "ambiguous") return;
    const key =
      match.kind === "new" ? `new:${match.slot}` : `old:${match.pillarId}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  });

  return {
    corners: matches,
    newPoints,
    shared: [...groups.values()].filter((group) => group.length > 1),
  };
}
