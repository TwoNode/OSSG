/**
 * The pillar register: numbering the corners of a plan (ossg/docs/platform.md
 * "Pillar register"). Always called inside the transaction that approves the
 * plan, so an approval that fails uses no number.
 */
import { prisma, type Prisma } from "@/ossg/host/db";
import { ConflictError, ValidationError } from "@/ossg/host/http";
import { matchCorners, openRing, type Point } from "@/ossg/domain/matching";
import {
  PILLAR_SETTING_KEY,
  pillarLabel,
  type OssgSeriesName,
} from "@/ossg/domain/numbering";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import {
  lockRegister,
  nextCounter,
  saveCounter,
} from "@/ossg/server/services/counters";
import { getSetting } from "@/ossg/server/services/settingsService";

type Tx = Prisma.TransactionClient;

/** A transaction long enough to wait its turn and number a large parcel. */
export const numberingTransaction = <T>(run: (tx: Tx) => Promise<T>) =>
  prisma.$transaction(run, { maxWait: 30_000, timeout: 60_000 });

export type AmbiguousCorner = {
  corner: number;
  candidates: { id: string; label: string }[];
};

/** An officer has to choose which registered pillar these corners are. */
export class AmbiguousCornersError extends ConflictError {
  constructor(public corners: AmbiguousCorner[]) {
    const first = corners[0];
    super(
      `Corner ${first.corner + 1} matches ${first.candidates.map((c) => c.label).join(" and ")}. Pick one.`
    );
  }
}

export type NumberCornersInput = {
  stateId: string;
  series: OssgSeriesName;
  /** The caller's name for this parcel. Numbering it again replaces what it used before. */
  planRef: string;
  /** For example "EPSG:26331". */
  crs: string;
  /** Original easting and northing, in order around the parcel. */
  corners: Point[];
  picks?: Record<number, string>;
};

/** The registered pillars near a parcel: a little wider than the tolerance. */
export function findNearbyPillars(
  db: Tx,
  input: { stateId: string; crs: string; corners: Point[] },
  tolerance: { easting: number; northing: number }
) {
  const { stateId, crs, corners } = input;
  const range = (values: number[], by: number) => ({
    gte: Math.min(...values) - by - 0.01,
    lte: Math.max(...values) + by + 0.01,
  });
  return db.ossgPillar.findMany({
    where: {
      stateId,
      crs,
      freedAt: null,
      easting: range(
        corners.map((c) => c.easting),
        tolerance.easting
      ),
      northing: range(
        corners.map((c) => c.northing),
        tolerance.northing
      ),
    },
    orderBy: [{ series: "asc" }, { counter: "asc" }],
  });
}

/** Gives a new pillar its number: a freed Regularization number first, then the next one. */
async function takeNumber(
  tx: Tx,
  input: { stateId: string; series: OssgSeriesName; crs: string },
  point: Point,
  rule: { prefix: string; start: number }
) {
  const { stateId, series, crs } = input;
  const place = { crs, easting: point.easting, northing: point.northing };

  if (series === "REGULARIZATION") {
    const freed = await tx.ossgPillar.findFirst({
      where: { stateId, series, freedAt: { not: null } },
      orderBy: { counter: "asc" },
    });
    if (freed) {
      return tx.ossgPillar.update({
        where: { id: freed.id },
        data: { ...place, freedAt: null },
      });
    }
  }

  let counter = await nextCounter(tx, stateId, `PILLAR:${series}`, rule.start);
  let label = pillarLabel(rule.prefix, counter);
  // A changed prefix or an imported alias may already hold this text.
  while (
    await tx.ossgPillar.findFirst({
      where: { stateId, OR: [{ label }, { aliases: { has: label } }] },
      select: { id: true },
    })
  ) {
    label = pillarLabel(rule.prefix, ++counter);
  }
  await saveCounter(tx, stateId, `PILLAR:${series}`, counter + 1);
  return tx.ossgPillar.create({
    data: { stateId, series, counter, label, ...place },
  });
}

/**
 * Finds or gives a pillar number for every corner. Numbering the same `planRef`
 * again (a returned Regularization with a new shape) keeps the numbers that still
 * match, numbers the new corners and frees the Regularization numbers that no
 * plan uses any more.
 */
export async function numberCorners(
  tx: Tx,
  actor: OssgActor,
  input: NumberCornersInput
) {
  const corners = openRing(input.corners);
  if (
    corners.length < 3 ||
    !corners.every(
      (c) => Number.isFinite(c.easting) && Number.isFinite(c.northing)
    )
  ) {
    throw new ValidationError(
      { corners: "At least three corners with coordinates are needed" },
      "At least three corners with coordinates are needed"
    );
  }

  const { stateId, series, planRef, crs } = input;
  await lockRegister(tx, stateId);
  const tolerance = await getSetting("matching.tolerance", tx);
  const numbering = await getSetting("numbering.pillar", tx);
  const rule = numbering.value[PILLAR_SETTING_KEY[series]];

  const before = (await tx.ossgPillarUse.findMany({ where: { planRef } })).map(
    (use) => use.pillarId
  );
  await tx.ossgPillarUse.deleteMany({ where: { planRef } });

  const nearby = await findNearbyPillars(
    tx,
    { stateId, crs, corners },
    tolerance.value
  );

  const match = matchCorners(corners, nearby, tolerance.value, input.picks);
  const byId = new Map(nearby.map((p) => [p.id, p]));
  const ambiguous = match.corners.flatMap((corner, i) =>
    corner.kind === "ambiguous"
      ? [
          {
            corner: i,
            candidates: corner.candidates.map((id) => ({
              id,
              label: byId.get(id)!.label,
            })),
          },
        ]
      : []
  );
  if (ambiguous.length) throw new AmbiguousCornersError(ambiguous);

  const added: { id: string; label: string }[] = [];
  for (const point of match.newPoints) {
    added.push(await takeNumber(tx, input, point, rule));
  }

  const pillars = match.corners.map((corner, i) => {
    const pillar =
      corner.kind === "new"
        ? added[corner.slot]
        : byId.get((corner as { pillarId: string }).pillarId)!;
    return {
      corner: i,
      pillarId: pillar.id,
      label: pillar.label,
      isNew: corner.kind === "new",
    };
  });
  const used = [...new Set(pillars.map((p) => p.pillarId))];
  await tx.ossgPillarUse.createMany({
    data: used.map((pillarId) => ({ planRef, pillarId })),
  });

  // Freed after numbering, so one change never gives a number and takes it back.
  const dropped = await tx.ossgPillar.findMany({
    where: {
      id: { in: before.filter((id) => !used.includes(id)) },
      series: "REGULARIZATION",
      uses: { none: {} },
    },
    orderBy: { counter: "asc" },
  });
  await tx.ossgPillar.updateMany({
    where: { id: { in: dropped.map((p) => p.id) } },
    data: { freedAt: new Date() },
  });
  const freed = dropped.map((p) => p.label);

  await writeAudit(tx, actor, {
    action: "PILLARS_NUMBERED",
    entity: "Plan",
    entityId: planRef,
    after: {
      series,
      numbers: [...new Set(pillars.map((p) => p.label))],
      added: added.map((p) => p.label),
      freed,
    },
  });

  return {
    pillars,
    /** Groups of corners that share one pillar: show the officer a notice. */
    shared: match.shared,
    freed,
    /** For the application to keep: what these numbers were worked out with. */
    versions: {
      tolerance: tolerance.version,
      numbering: numbering.version,
    },
  };
}

export type RenumberInput = NumberCornersInput & {
  /** The pillar number at each corner of the plan before the change, in order. */
  previousLabels: string[];
};

/** What happened to a corner's pillar number when a plan's shape changed. */
export type CornerOutcome = "kept" | "moved" | "registered" | "new";

/**
 * Numbers the corners of a plan whose shape an officer changed after approval
 * (ossg/docs/clearance.md "Changing an approved plan"). Corners that match a
 * registered pillar by place take its number, as `numberCorners` does. A corner
 * that matches nothing takes over the number of the pillar the plan had at the
 * same position, which moves to the new place, so changing coordinates without
 * changing how many corners there are keeps every number. A shorter plan leaves
 * the last numbers unused: they are never freed, so nothing else is given them.
 * A longer plan gets new numbers for the extra corners. A pillar another plan
 * also stands on is never moved.
 */
export async function renumberCorners(
  tx: Tx,
  actor: OssgActor,
  input: RenumberInput
) {
  const corners = openRing(input.corners);
  if (
    corners.length < 3 ||
    !corners.every(
      (c) => Number.isFinite(c.easting) && Number.isFinite(c.northing)
    )
  ) {
    throw new ValidationError(
      { corners: "At least three corners with coordinates are needed" },
      "At least three corners with coordinates are needed"
    );
  }

  const { stateId, series, planRef, crs, previousLabels } = input;
  await lockRegister(tx, stateId);
  const tolerance = await getSetting("matching.tolerance", tx);
  const numbering = await getSetting("numbering.pillar", tx);
  const rule = numbering.value[PILLAR_SETTING_KEY[series]];

  const ownUses = await tx.ossgPillarUse.findMany({
    where: { planRef },
    include: { pillar: true },
  });
  const otherUses = ownUses.length
    ? await tx.ossgPillarUse.findMany({
        where: {
          pillarId: { in: ownUses.map((u) => u.pillarId) },
          planRef: { not: planRef },
        },
        select: { pillarId: true },
      })
    : [];
  const sharedWithOthers = new Set(otherUses.map((u) => u.pillarId));

  // The plan's own pillar at each old corner, if this plan alone stands on it.
  const seen = new Set<string>();
  const movable = previousLabels.map((label) => {
    const pillar = ownUses.find((u) => u.pillar.label === label)?.pillar;
    if (
      !pillar ||
      pillar.series !== series ||
      sharedWithOthers.has(pillar.id) ||
      seen.has(pillar.id)
    ) {
      return undefined;
    }
    seen.add(pillar.id);
    return pillar;
  });

  const nearby = await findNearbyPillars(
    tx,
    { stateId, crs, corners },
    tolerance.value
  );
  const match = matchCorners(corners, nearby, tolerance.value, input.picks);
  const byId = new Map(nearby.map((p) => [p.id, p]));
  const ambiguous = match.corners.flatMap((corner, i) =>
    corner.kind === "ambiguous"
      ? [
          {
            corner: i,
            candidates: corner.candidates.map((id) => ({
              id,
              label: byId.get(id)!.label,
            })),
          },
        ]
      : []
  );
  if (ambiguous.length) throw new AmbiguousCornersError(ambiguous);

  const claimed = new Set<string>();
  for (const corner of match.corners) {
    if (corner.kind === "registered") claimed.add(corner.pillarId);
  }
  const free = (pillar: (typeof movable)[number]) =>
    !!pillar && !claimed.has(pillar.id);

  // A new place first takes the number the plan had at the same position, then
  // any number the plan has left over, then a new number.
  const slotPillar: ((typeof movable)[number] | undefined)[] =
    match.newPoints.map(() => undefined);
  const firstCorner = match.newPoints.map((_, slot) =>
    match.corners.findIndex((c) => c.kind === "new" && c.slot === slot)
  );
  const taken = new Set<string>();
  slotPillar.forEach((_, slot) => {
    const pillar = movable[firstCorner[slot]];
    if (pillar && free(pillar) && !taken.has(pillar.id)) {
      slotPillar[slot] = pillar;
      taken.add(pillar.id);
    }
  });
  const leftover = movable.filter((p) => free(p) && !taken.has(p!.id));
  slotPillar.forEach((pillar, slot) => {
    if (pillar) return;
    const next = leftover.shift();
    if (next) {
      slotPillar[slot] = next;
      taken.add(next.id);
    }
  });

  const slots: { id: string; label: string; reused: boolean }[] = [];
  for (const [slot, point] of match.newPoints.entries()) {
    const reuse = slotPillar[slot];
    if (reuse) {
      await tx.ossgPillar.update({
        where: { id: reuse.id },
        data: {
          crs,
          easting: point.easting,
          northing: point.northing,
          freedAt: null,
        },
      });
      slots.push({ id: reuse.id, label: reuse.label, reused: true });
    } else {
      const made = await takeNumber(tx, input, point, rule);
      slots.push({ id: made.id, label: made.label, reused: false });
    }
  }

  const pillars = match.corners.map((corner, i) => {
    if (corner.kind === "new") {
      const slot = slots[corner.slot];
      return {
        corner: i,
        pillarId: slot.id,
        label: slot.label,
        outcome: (slot.reused ? "moved" : "new") as CornerOutcome,
      };
    }
    const pillar = byId.get((corner as { pillarId: string }).pillarId)!;
    return {
      corner: i,
      pillarId: pillar.id,
      label: pillar.label,
      outcome: (previousLabels[i] === pillar.label
        ? "kept"
        : "registered") as CornerOutcome,
    };
  });

  const used = [...new Set(pillars.map((p) => p.pillarId))];
  const unused = [
    ...new Set(
      ownUses
        .filter((u) => !used.includes(u.pillarId))
        .map((u) => u.pillar.label)
    ),
  ];
  await tx.ossgPillarUse.deleteMany({ where: { planRef } });
  await tx.ossgPillarUse.createMany({
    data: used.map((pillarId) => ({ planRef, pillarId })),
  });

  await writeAudit(tx, actor, {
    action: "PILLARS_RENUMBERED",
    entity: "Plan",
    entityId: planRef,
    before: { numbers: [...new Set(previousLabels)] },
    after: {
      series,
      numbers: [...new Set(pillars.map((p) => p.label))],
      added: slots.filter((s) => !s.reused).map((s) => s.label),
      moved: slots.filter((s) => s.reused).map((s) => s.label),
      unused,
    },
  });

  return {
    pillars,
    shared: match.shared,
    unused,
    versions: {
      tolerance: tolerance.version,
      numbering: numbering.version,
    },
  };
}
