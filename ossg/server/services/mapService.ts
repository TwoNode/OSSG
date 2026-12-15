/** Plans as shapes on a map. */
import { prisma } from "@/ossg/host/db";
import { imageryShift, utmToLonLat } from "@/ossg/host/geo";
import type {
  CaseMap,
  CaseService,
  LonLat,
  ParcelOnMap,
} from "@/ossg/domain/cases";
import type { CrsCode } from "@/ossg/domain/geometry";
import type { Point } from "@/ossg/domain/matching";

/** More than this and only the newest are drawn. */
export const MAP_LIMIT = 2000;

export function parcelOnMap(
  crs: CrsCode,
  corners: Point[],
  labels: string[]
): ParcelOnMap {
  const points = corners.map((c) => utmToLonLat(c.easting, c.northing, crs));
  return {
    ring: [...points, points[0]],
    pillars: labels.map((label, i) => ({ label, at: points[i] })),
  };
}

/** Turns a plan's corners into where they fall on Google's imagery. */
export async function imageryPlacer() {
  const { eastingShift, northingShift } = await imageryShift();
  return (crs: CrsCode, corners: Point[]): LonLat[] =>
    corners.map((c) =>
      utmToLonLat(c.easting + eastingShift, c.northing + northingShift, crs)
    );
}

/** Every plan of a service, whatever the officer’s area. */
export async function caseMap(
  service: CaseService = "REGULARIZATION"
): Promise<CaseMap> {
  const [rows, total] = await Promise.all([
    prisma.ossgCase.findMany({
      where: { service },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: MAP_LIMIT,
      select: {
        id: true,
        nameOnPlan: true,
        planNumber: true,
        stage: true,
        returned: true,
        crs: true,
        corners: true,
        pillarLabels: true,
      },
    }),
    prisma.ossgCase.count({ where: { service } }),
  ]);
  return {
    total,
    plans: rows.map(({ crs, corners, pillarLabels, ...plan }) => ({
      ...plan,
      ...parcelOnMap(
        crs as CrsCode,
        corners as unknown as Point[],
        pillarLabels
      ),
    })),
  };
}
