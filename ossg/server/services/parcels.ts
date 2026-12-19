/**
 * From typed coordinates to a parcel: reading them, finding the area they lie in
 * and saying what numbering would do. Shared by every service.
 */
import { prisma } from "@/ossg/host/db";
import { boundaryUnder } from "@/ossg/host/boundaries";
import { utmToLonLat } from "@/ossg/host/geo";
import { areaPath, areasFromRows, type AreaRow } from "@/ossg/domain/areas";
import type { CornerPreview } from "@/ossg/domain/cases";
import {
  parseCoordinates,
  ringProblems,
  type CrsCode,
} from "@/ossg/domain/geometry";
import { matchCorners, type Point } from "@/ossg/domain/matching";
import { invalid } from "@/ossg/server/services/caseRules";
import { findNearbyPillars } from "@/ossg/server/services/registerService";
import { getSetting } from "@/ossg/server/services/settingsService";

export type CoordinatesInput = {
  crs: CrsCode;
  coordinates: string;
  /** The officer's choice for a corner matching several pillars. */
  picks?: Record<string, string>;
};

/**
 * The corners, with the repeated ones already left out, and what to tell the
 * officer about that. Saving and previewing read the same corners.
 */
export function readCornersNoted(text: string): {
  corners: Point[];
  repeats: string[];
} {
  const { corners, problems, repeats } = parseCoordinates(text);
  const all = problems.length ? problems : ringProblems(corners);
  if (all.length) {
    throw invalid("coordinates", all.slice(0, 3).join(" "));
  }
  return { corners, repeats };
}

export function readCorners(text: string): Point[] {
  return readCornersNoted(text).corners;
}

/** The loaded area a parcel mostly lies in. */
export async function locate(crs: CrsCode, corners: Point[]) {
  const ring = [...corners, corners[0]].map((c) =>
    utmToLonLat(c.easting, c.northing, crs)
  );
  const place = await boundaryUnder({ type: "Polygon", coordinates: [ring] });
  if (!place) {
    throw invalid(
      "coordinates",
      "These coordinates are outside every boundary. Check them and the coordinate system."
    );
  }
  const key = areasFromRows([place]).at(-1)?.key;
  const area = key
    ? await prisma.ossgAdminArea.findUnique({ where: { key } })
    : null;
  if (!area) {
    throw invalid(
      "coordinates",
      "The areas for this place have not been loaded."
    );
  }
  return area;
}

/** "Ikeja › Ward 1". */
export async function pathOf(stateId: string, areaId: string) {
  const areas = await prisma.ossgAdminArea.findMany({ where: { stateId } });
  const byId = new Map<string, AreaRow>(areas.map((a) => [a.id, a]));
  return areaPath(byId.get(areaId)!, byId);
}

/** What the register holds for each corner, without numbering anything. */
export async function matchPreview(
  stateId: string,
  input: CoordinatesInput,
  corners: Point[]
): Promise<(Point & { match: CornerPreview })[]> {
  const tolerance = await getSetting("matching.tolerance");
  const nearby = await findNearbyPillars(
    prisma,
    { stateId, crs: input.crs, corners },
    tolerance.value
  );
  const byId = new Map(nearby.map((p) => [p.id, p.label]));
  const match = matchCorners(corners, nearby, tolerance.value, input.picks);

  return corners.map((corner, i) => {
    const found = match.corners[i];
    return {
      ...corner,
      match:
        found.kind === "registered"
          ? { kind: "registered", label: byId.get(found.pillarId)! }
          : found.kind === "ambiguous"
            ? {
                kind: "ambiguous",
                candidates: found.candidates.map((id) => ({
                  id,
                  label: byId.get(id)!,
                })),
              }
            : { kind: "new" },
    };
  });
}
