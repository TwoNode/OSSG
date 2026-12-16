/**
 * HOST ADAPTER: the administrative boundary layer, a table the host owns and
 * loads. OSSG only reads it. See ossg/README.md "Dependencies on the host".
 */
import prisma from "@/lib/prisma";
import type { BoundaryRow } from "@/ossg/domain/areas";

export async function listBoundaryStates(): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ statename: string }[]>`
    SELECT DISTINCT statename FROM "nigeria_ward_admin_boundaries"
    WHERE statename IS NOT NULL ORDER BY statename
  `;
  return rows.map((r) => r.statename);
}

/**
 * The place a shape mostly lies in: the largest overlap, then the lowest id.
 * `geojson` is a WGS84 polygon.
 */
export async function boundaryUnder(
  geojson: object
): Promise<BoundaryRow | null> {
  const rows = await prisma.$queryRaw<BoundaryRow[]>`
    WITH shape AS (
      SELECT ST_MakeValid(
        ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(geojson)}), 4326)
      ) AS geom
    )
    SELECT b.statename, b.lganame, b.lcdaname, b.wardname
    FROM "nigeria_ward_admin_boundaries" b, shape
    WHERE ST_Intersects(b.geom, shape.geom)
    GROUP BY b.statename, b.lganame, b.lcdaname, b.wardname
    ORDER BY SUM(ST_Area(ST_Intersection(ST_MakeValid(b.geom), shape.geom))) DESC,
      MIN(b.id)
    LIMIT 1
  `;
  return rows[0] ?? null;
}

export async function boundaryRows(stateName: string): Promise<BoundaryRow[]> {
  return prisma.$queryRaw<BoundaryRow[]>`
    SELECT DISTINCT statename, lganame, lcdaname, wardname
    FROM "nigeria_ward_admin_boundaries"
    WHERE lower(statename) = lower(${stateName})
  `;
}
