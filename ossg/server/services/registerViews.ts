/** What the Register screen reads. Nothing here changes the register. */
import { prisma, Prisma } from "@/ossg/host/db";
import {
  OSSG_SERIES,
  PILLAR_SETTING_KEY,
  pillarLabel,
  type OssgSeriesName,
} from "@/ossg/domain/numbering";
import type {
  ClosePair,
  PillarRow,
  PlanNumberRow,
  RegisterPage,
  RegisterSummary,
} from "@/ossg/domain/register";
import { findHomeState, nextCounter } from "@/ossg/server/services/counters";
import { getSetting } from "@/ossg/server/services/settingsService";

export const REGISTER_PAGE_SIZE = 50;

export async function registerSummary(): Promise<RegisterSummary> {
  const state = await findHomeState(prisma);
  const tolerance = (await getSetting("matching.tolerance")).value;
  if (!state) {
    return { state: null, series: [], planNumbers: 0, tolerance, close: [] };
  }
  const numbering = (await getSetting("numbering.pillar")).value;

  const series = await Promise.all(
    OSSG_SERIES.map(async (name) => {
      const where = { stateId: state.id, series: name };
      const [issued, waiting, freed] = await Promise.all([
        prisma.ossgPillar.count({ where: { ...where, freedAt: null } }),
        prisma.ossgPillar.count({
          where: { ...where, freedAt: { not: null } },
        }),
        prisma.ossgPillar.findFirst({
          where: { ...where, freedAt: { not: null } },
          orderBy: { counter: "asc" },
          select: { label: true },
        }),
      ]);
      const { prefix, start } = numbering[PILLAR_SETTING_KEY[name]];
      const next =
        freed?.label ??
        pillarLabel(
          prefix,
          await nextCounter(prisma, state.id, `PILLAR:${name}`, start)
        );
      return { series: name, next, issued, waiting };
    })
  );

  return {
    state: state.name,
    series,
    planNumbers: await prisma.ossgPlanNumber.count({
      where: { stateId: state.id },
    }),
    tolerance,
    close: await closePillars(state.id, tolerance),
  };
}

/**
 * Registered pillars that are within the matching tolerance of each other. It
 * happens when the tolerance is widened; a new corner there will need a pick.
 */
async function closePillars(
  stateId: string,
  tolerance: { easting: number; northing: number }
): Promise<ClosePair[]> {
  const e = tolerance.easting + 0.0005;
  const n = tolerance.northing + 0.0005;
  return prisma.$queryRaw<ClosePair[]>(Prisma.sql`
    SELECT a."label" AS first, b."label" AS second
    FROM "OssgPillar" a
    JOIN "OssgPillar" b
      ON b."stateId" = a."stateId" AND b."crs" = a."crs" AND a."id" < b."id"
     AND b."easting" BETWEEN a."easting" - ${e}::float8 AND a."easting" + ${e}::float8
     AND b."northing" BETWEEN a."northing" - ${n}::float8 AND a."northing" + ${n}::float8
    WHERE a."stateId" = ${stateId}
      AND a."freedAt" IS NULL AND b."freedAt" IS NULL
    ORDER BY a."label"
    LIMIT 100
  `);
}

export async function listPillars(filter: {
  q?: string;
  series?: OssgSeriesName;
  page: number;
}): Promise<RegisterPage<PillarRow>> {
  const q = filter.q?.trim().toUpperCase();
  const where: Prisma.OssgPillarWhereInput = {
    series: filter.series,
    ...(q ? { OR: [{ label: { contains: q } }, { aliases: { has: q } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.ossgPillar.findMany({
      where,
      orderBy: [{ series: "asc" }, { counter: "asc" }],
      skip: (filter.page - 1) * REGISTER_PAGE_SIZE,
      take: REGISTER_PAGE_SIZE,
      include: { _count: { select: { uses: true } } },
    }),
    prisma.ossgPillar.count({ where }),
  ]);
  return {
    rows: rows.map((p) => ({
      id: p.id,
      label: p.label,
      series: p.series,
      crs: p.crs,
      easting: p.easting,
      northing: p.northing,
      free: p.freedAt !== null,
      plans: p._count.uses,
    })),
    total,
    page: filter.page,
    pageSize: REGISTER_PAGE_SIZE,
  };
}

export async function listPlanNumbers(filter: {
  q?: string;
  page: number;
}): Promise<RegisterPage<PlanNumberRow>> {
  const q = filter.q?.trim();
  const where: Prisma.OssgPlanNumberWhereInput = q
    ? { number: { contains: q, mode: "insensitive" } }
    : {};
  const [rows, total] = await Promise.all([
    prisma.ossgPlanNumber.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { counter: "desc" }],
      skip: (filter.page - 1) * REGISTER_PAGE_SIZE,
      take: REGISTER_PAGE_SIZE,
      select: { id: true, number: true, series: true, createdAt: true },
    }),
    prisma.ossgPlanNumber.count({ where }),
  ]);
  return {
    rows,
    total,
    page: filter.page,
    pageSize: REGISTER_PAGE_SIZE,
  };
}
