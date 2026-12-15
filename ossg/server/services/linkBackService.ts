/**
 * Link-back: the surveyor has added, in Surfboard, a plan whose number is one
 * the Office cleared by the direct route. Surfboard asks here whether it is the
 * same plan (ossg/docs/link-back.md). Link only when ALL hold: the number
 * belongs to a directly cleared plan not linked to anything, the surveyor's
 * SURCON number is the one on that Clearance, and the shape matches. Otherwise
 * nothing happens and no officer is told; the surveyor is told why.
 */
import { prisma } from "@/ossg/host/db";
import { utmToLonLat } from "@/ossg/host/geo";
import {
  markLinked,
  readPlans,
  surveyorContact,
} from "@/ossg/host/surfboardPlans";
import {
  ConflictError,
  ValidationError,
  NotFoundError,
} from "@/ossg/host/http";
import type { CrsCode } from "@/ossg/domain/geometry";
import {
  normalizePlanNumber,
  notLinked,
  surconKey,
  type LinkResult,
} from "@/ossg/domain/linkBack";
import type { Point } from "@/ossg/domain/matching";
import {
  pillarCoordinates,
  polygonVertices,
  shapeProblem,
} from "@/ossg/domain/shapeCheck";
import { CALLS_SURFBOARD } from "@/ossg/server/services/applicationView";
import { clearanceOfPlans } from "@/ossg/server/services/planLocks";
import { readCorners } from "@/ossg/server/services/parcels";

/** Corners typed the same, to a centimetre and in the same order. */
const samePoints = (a: Point[], b: Point[]) =>
  a.length === b.length &&
  a.every(
    (p, i) =>
      Math.abs(p.easting - b[i].easting) < 0.01 &&
      Math.abs(p.northing - b[i].northing) < 0.01
  );

/** Whether the Surfboard plan's own pillars are these corners in this order, so their numbers may be written. */
function ownPillarsAre(pillars: unknown, corners: Point[]): boolean {
  const text = pillarCoordinates(pillars);
  if (!text) return false;
  try {
    return samePoints(readCorners(text), corners);
  } catch {
    return false;
  }
}

class AlreadyLinked extends Error {}

/** Surfboard refusing is an answer; Surfboard not answering is not. */
const refusal = (err: unknown): string | null =>
  err instanceof ConflictError ||
  err instanceof ValidationError ||
  err instanceof NotFoundError
    ? err.message
    : null;

/** The answer for a plan that is already linked to a directly cleared plan, or null. */
async function linkedTo(planId: string): Promise<LinkResult | null> {
  const done = await prisma.ossgClearancePlan.findFirst({
    where: {
      surfboardPlanId: planId,
      clearance: { source: "DIRECT", status: "APPROVED" },
    },
    select: { planNumber: true, clearance: { select: { number: true } } },
  });
  return done?.planNumber && done.clearance.number
    ? {
        linked: true,
        clearanceNumber: done.clearance.number,
        planNumber: done.planNumber,
      }
    : null;
}

export async function linkSurfboardPlan(
  userId: string,
  planId: string
): Promise<LinkResult> {
  const [row] = await readPlans([planId]);
  if (!row || row.deleted || row.ownerId !== userId) {
    return notLinked("PLAN_UNAVAILABLE");
  }
  const number = normalizePlanNumber(row.planNumber);
  if (!number) return notLinked("NO_PLAN_NUMBER");
  const done = await linkedTo(planId);
  if (done) return done;
  if ((await clearanceOfPlans([planId])).size > 0) {
    return notLinked("ALREADY_CLEARED");
  }

  // Only the direct route: a number copied from a plan cleared through
  // Surfboard is already on a Surfboard plan and finds nothing here.
  const found = await prisma.ossgClearancePlan.findFirst({
    where: {
      planNumber: { equals: number, mode: "insensitive" },
      clearance: { source: "DIRECT", status: "APPROVED" },
    },
    select: {
      id: true,
      crs: true,
      corners: true,
      pillarLabels: true,
      planNumber: true,
      surfboardPlanId: true,
      clearance: { select: { number: true, surconNumber: true } },
    },
  });
  if (!found || !found.planNumber || !found.clearance.number) {
    return notLinked("NOT_FOUND");
  }
  if (found.surfboardPlanId) return notLinked("ALREADY_LINKED");

  // The placeholder SURCON number Surfboard makes up counts as none.
  const surveyor = await surveyorContact(userId);
  if (!surveyor?.surconNumber) return notLinked("NO_SURCON");
  if (
    surconKey(surveyor.surconNumber) !== surconKey(found.clearance.surconNumber)
  ) {
    return notLinked("SURVEYOR_MISMATCH");
  }

  const stored = polygonVertices(row.geometry);
  const corners = found.corners as unknown as Point[];
  const lonLat = corners.map((c) =>
    utmToLonLat(c.easting, c.northing, found.crs as CrsCode)
  );
  if (!stored || shapeProblem(lonLat, stored)) {
    return notLinked("SHAPE_MISMATCH");
  }

  const aligned =
    found.pillarLabels.length === corners.length &&
    ownPillarsAre(row.pillars, corners);

  try {
    await prisma.$transaction(async (tx) => {
      // The first to claim it wins; a second request for the same plan finds it taken.
      const claimed = await tx.ossgClearancePlan.updateMany({
        where: { id: found.id, surfboardPlanId: null },
        data: {
          surfboardPlanId: planId,
          linkedAt: new Date(),
          linkedByUserId: userId,
        },
      });
      if (claimed.count !== 1) throw new AlreadyLinked();
      // Before this commits: if Surfboard refuses, nothing is saved here.
      await markLinked({
        planId,
        surveyorUserId: userId,
        clearanceNumber: found.clearance.number!,
        planNumber: found.planNumber!,
        pillarLabels: aligned ? found.pillarLabels : null,
      });
    }, CALLS_SURFBOARD);
  } catch (err) {
    // Someone else claimed it first: if that was this same plan (asked twice at once), it is done.
    if (err instanceof AlreadyLinked) {
      return (await linkedTo(planId)) ?? notLinked("ALREADY_LINKED");
    }
    const said = refusal(err);
    if (said === null) throw err;
    return notLinked("REFUSED", said);
  }
  return {
    linked: true,
    clearanceNumber: found.clearance.number,
    planNumber: found.planNumber,
  };
}
