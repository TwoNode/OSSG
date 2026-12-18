/**
 * Revocation Officer 1's plan (ossg/docs/revocation.md): the pillar table, the
 * area, and the flags. No number is made here: pillar numbers and the plan number
 * come from offline work, and are only compared with what is already held.
 */
import { prisma, type Prisma } from "@/ossg/host/db";
import {
  ConflictError,
  consumeRateLimit,
  NotFoundError,
  RateLimitError,
} from "@/ossg/host/http";
import { aiPillarRows, aiPlanNumber } from "@/ossg/host/planReader";
import { extractPdfTextAndItems } from "@/ossg/host/recordCopy";
import type { CaseSaved } from "@/ossg/domain/cases";
import { NAME_NOT_READ } from "@/ossg/domain/planName";
import {
  plausible,
  ringArea,
  ringProblems,
  type CrsCode,
} from "@/ossg/domain/geometry";
import type { Point } from "@/ossg/domain/matching";
import {
  labelKey,
  MAX_LABEL,
  parsePillarTable,
  pillarFlags,
  type KnownPillar,
  type PillarFlag,
  type PillarRow,
  type RevocationPreview,
} from "@/ossg/domain/revocation";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import { officerFor } from "@/ossg/server/services/caseAccess";
import {
  changedElsewhere,
  findCase,
  holds,
  invalid,
  nameOf,
} from "@/ossg/server/services/caseRules";
import { locate, pathOf } from "@/ossg/server/services/parcels";
import { readTitleBlock } from "@/ossg/server/services/planName";
import { findNearbyPillars } from "@/ossg/server/services/registerService";
import { getSetting } from "@/ossg/server/services/settingsService";

export type TableInput = { crs: CrsCode; rows: PillarRow[] };

/** The name and the plan number are read from the PDF when it is added; both may be typed. */
export type NewRevocationInput = TableInput & {
  nameOnPlan?: string;
  location?: string;
  planNumber?: string;
};

const HOUR_MS = 60 * 60 * 1000;

const notYours = () =>
  new ConflictError(
    "This place is not in your area. Its Revocation Officer 1 has to prepare the plan."
  );

function checkShape(rows: PillarRow[]): Point[] {
  const corners = rows.map(({ easting, northing }) => ({ easting, northing }));
  const problems = ringProblems(corners);
  if (problems.length) {
    throw invalid("rows", problems.slice(0, 3).join(" "));
  }
  return corners;
}

/** Offline numbers and register numbers that could disagree with these rows. */
export async function flagsFor(
  input: TableInput & { stateId: string; caseId?: string }
): Promise<PillarFlag[]> {
  const { stateId, crs, rows, caseId } = input;
  const tolerance = (await getSetting("matching.tolerance")).value;
  const keys = [...new Set(rows.map((r) => labelKey(r.label)).filter(Boolean))];
  const range = (values: number[], by: number) => ({
    gte: Math.min(...values) - by - 0.01,
    lte: Math.max(...values) + by + 0.01,
  });

  const [near, named, offline] = await Promise.all([
    findNearbyPillars(prisma, { stateId, crs, corners: rows }, tolerance),
    prisma.ossgPillar.findMany({
      where: { stateId, freedAt: null, label: { in: keys } },
    }),
    prisma.ossgOfflinePillar.findMany({
      where: {
        stateId,
        caseId: caseId ? { not: caseId } : undefined,
        OR: [
          { labelKey: { in: keys } },
          {
            crs,
            easting: range(
              rows.map((r) => r.easting),
              tolerance.easting
            ),
            northing: range(
              rows.map((r) => r.northing),
              tolerance.northing
            ),
          },
        ],
      },
      include: { case: { select: { planNumber: true, nameOnPlan: true } } },
      take: 2000,
    }),
  ]);

  const known: KnownPillar[] = [
    ...[...new Map([...near, ...named].map((p) => [p.id, p])).values()].map(
      (p) => ({
        label: p.label,
        easting: p.easting,
        northing: p.northing,
        crs: p.crs,
        where: "the register",
      })
    ),
    ...offline.map((p) => ({
      label: p.label,
      easting: p.easting,
      northing: p.northing,
      crs: p.crs,
      where: `plan ${p.case.planNumber ?? (p.case.nameOnPlan || NAME_NOT_READ)}`,
    })),
  ];
  return pillarFlags(rows, crs, known, tolerance);
}

/**
 * The table the text holds, read by the fixed reader. The AI service is asked
 * only when `useAi` is set, and may only return coordinates the text contains.
 */
async function readRows(
  actor: OssgActor,
  text: string,
  useAi: boolean
): Promise<PillarRow[]> {
  if (!useAi) return parsePillarTable(text);

  if (
    !(await consumeRateLimit(`ossg-ai-table:${actor.id}`, undefined, {
      max: 30,
      windowMs: HOUR_MS,
    }))
  ) {
    throw new RateLimitError();
  }
  const read = await aiPillarRows(text);
  if (!read) {
    throw invalid(
      "coordinates",
      "The AI service could not read this. Type the table or change the text."
    );
  }
  const written = text.replace(/[\s,]/g, "");
  return read.flatMap((row) => {
    const easting = Number(row.easting);
    const northing = Number(row.northing);
    const copied = [row.easting, row.northing].every((value) =>
      written.includes(String(value).replace(/[\s,]/g, ""))
    );
    return copied && plausible(easting) && plausible(northing)
      ? [
          {
            label: String(row.pillar ?? "")
              .trim()
              .slice(0, MAX_LABEL),
            easting,
            northing,
          },
        ]
      : [];
  });
}

/** Reads pasted text, or checks an edited table, without saving anything. */
export async function previewTable(
  actor: OssgActor,
  input: {
    crs: CrsCode;
    text?: string;
    useAi?: boolean;
    rows?: PillarRow[];
    caseId?: string;
  }
): Promise<RevocationPreview> {
  const rows =
    input.rows ?? (await readRows(actor, input.text ?? "", !!input.useAi));
  if (!rows.length) {
    throw invalid("coordinates", "No coordinates found.");
  }
  const corners = checkShape(rows);
  const area = await locate(input.crs, corners);
  const [officer, areaName, flags] = await Promise.all([
    officerFor(prisma, "REVOCATION_OFFICER_1", area.id),
    pathOf(area.stateId, area.id),
    flagsFor({
      stateId: area.stateId,
      crs: input.crs,
      rows,
      caseId: input.caseId,
    }),
  ]);
  return {
    rows,
    areaSqm: ringArea(corners),
    areaName,
    yours: officer === actor.id,
    flags,
  };
}

/** A confirmed table: every corner has its number. */
function confirmed(rows: PillarRow[]) {
  const clean = rows.map((r) => ({ ...r, label: r.label.trim() }));
  const missing = clean.findIndex((r) => !r.label);
  if (missing >= 0) {
    throw invalid("rows", `Corner ${missing + 1} has no pillar number.`);
  }
  return { rows: clean, corners: checkShape(clean) };
}

async function assertOfficerFor(
  db: Prisma.TransactionClient,
  actor: OssgActor,
  areaId: string
) {
  if ((await officerFor(db, "REVOCATION_OFFICER_1", areaId)) !== actor.id) {
    throw notYours();
  }
}

const offlineRows = (
  caseId: string,
  stateId: string,
  crs: string,
  rows: PillarRow[]
) =>
  rows.map((r, position) => ({
    caseId,
    stateId,
    crs,
    position,
    label: r.label,
    labelKey: labelKey(r.label),
    easting: r.easting,
    northing: r.northing,
  }));

const saved = (
  id: string,
  planNumber: string | null,
  rows: PillarRow[]
): CaseSaved => ({
  id,
  planNumber,
  pillars: rows.map((r, i) => ({
    corner: i + 1,
    label: r.label,
    isNew: false,
  })),
  freed: [],
});

export async function createRevocation(
  actor: OssgActor,
  input: NewRevocationInput
): Promise<CaseSaved> {
  const { rows, corners } = confirmed(input.rows);
  const area = await locate(input.crs, corners);
  const planNumber = input.planNumber?.trim() || null;

  return prisma.$transaction(async (tx) => {
    await assertOfficerFor(tx, actor, area.id);
    const created = await tx.ossgCase.create({
      data: {
        service: "REVOCATION",
        stage: "REVOCATION_1",
        stateId: area.stateId,
        nameOnPlan: input.nameOnPlan?.trim() ?? "",
        location: input.location || null,
        areaId: area.id,
        crs: input.crs,
        corners,
        areaSqm: ringArea(corners),
        pillarLabels: rows.map((r) => r.label),
        planNumber,
        createdById: actor.id,
        createdByName: nameOf(actor),
      },
    });
    await tx.ossgOfflinePillar.createMany({
      data: offlineRows(created.id, area.stateId, input.crs, rows),
    });
    await tx.ossgCaseEvent.create({
      data: {
        caseId: created.id,
        action: "CREATED",
        stage: "REVOCATION_1",
        actorId: actor.id,
        actorName: nameOf(actor),
      },
    });
    await writeAudit(tx, actor, {
      action: "CASE_CREATED",
      entity: "Case",
      entityId: created.id,
      after: {
        service: "REVOCATION",
        nameOnPlan: input.nameOnPlan?.trim() ?? "",
        planNumber,
        areaId: area.id,
      },
    });
    return saved(created.id, planNumber, rows);
  });
}

/** The plan, if Revocation Officer 1 holds it and saw it as it is. */
async function held(actor: OssgActor, caseId: string, version: number) {
  const plan = await findCase(caseId);
  if (!(await holds(prisma, actor, plan, "REVOCATION_1"))) {
    throw new ConflictError("This plan is not with you.");
  }
  if (plan.version !== version) throw changedElsewhere();
  return plan;
}

export async function changeTable(
  actor: OssgActor,
  caseId: string,
  input: TableInput & { version: number }
): Promise<CaseSaved> {
  const plan = await held(actor, caseId, input.version);
  const { rows, corners } = confirmed(input.rows);
  const area = await locate(input.crs, corners);
  if (area.stateId !== plan.stateId) {
    throw invalid("rows", "A plan cannot move to another state.");
  }

  return prisma.$transaction(async (tx) => {
    await assertOfficerFor(tx, actor, area.id);
    const changed = await tx.ossgCase.updateMany({
      where: { id: caseId, version: input.version, stage: "REVOCATION_1" },
      data: {
        areaId: area.id,
        crs: input.crs,
        corners,
        areaSqm: ringArea(corners),
        pillarLabels: rows.map((r) => r.label),
        version: { increment: 1 },
      },
    });
    if (changed.count === 0) throw changedElsewhere();
    await tx.ossgOfflinePillar.deleteMany({ where: { caseId } });
    await tx.ossgOfflinePillar.createMany({
      data: offlineRows(caseId, plan.stateId, input.crs, rows),
    });
    await tx.ossgCaseEvent.create({
      data: {
        caseId,
        action: "COORDINATES_CHANGED",
        stage: "REVOCATION_1",
        actorId: actor.id,
        actorName: nameOf(actor),
      },
    });
    await writeAudit(tx, actor, {
      action: "CASE_COORDINATES_CHANGED",
      entity: "Case",
      entityId: caseId,
      before: { corners: plan.corners, pillars: plan.pillarLabels },
      after: { corners, pillars: rows.map((r) => r.label) },
    });
    return saved(caseId, plan.planNumber, rows);
  });
}

export async function changePlanNumber(
  actor: OssgActor,
  caseId: string,
  input: { planNumber: string; version: number }
) {
  const plan = await held(actor, caseId, input.version);
  const planNumber = input.planNumber.trim();

  await prisma.$transaction(async (tx) => {
    const changed = await tx.ossgCase.updateMany({
      where: { id: caseId, version: input.version, stage: "REVOCATION_1" },
      data: { planNumber, version: { increment: 1 } },
    });
    if (changed.count === 0) throw changedElsewhere();
    await tx.ossgCaseEvent.create({
      data: {
        caseId,
        action: "PLAN_NUMBER_CHANGED",
        stage: "REVOCATION_1",
        comment: planNumber,
        actorId: actor.id,
        actorName: nameOf(actor),
      },
    });
    await writeAudit(tx, actor, {
      action: "CASE_PLAN_NUMBER_CHANGED",
      entity: "Case",
      entityId: caseId,
      before: { planNumber: plan.planNumber },
      after: { planNumber },
    });
  });
  return { planNumber };
}

/**
 * Fills an empty plan number from the drawing just uploaded, as written after
 * "PLAN NO". Where the drawing does not show it plainly, the AI reader is asked if
 * the host has one. A drawing that cannot be read leaves it for the officer to type.
 */
export async function readPlanNumber(
  actor: OssgActor,
  caseId: string,
  pdf: Buffer
): Promise<void> {
  const plan = await prisma.ossgCase.findUnique({ where: { id: caseId } });
  if (!plan) throw new NotFoundError("Plan");
  if (plan.planNumber) return;

  let planNumber: string | null = null;
  try {
    const title = await readTitleBlock(pdf);
    planNumber = title.planNumber ?? (await aiPlanNumber(title.text));
  } catch {
    return;
  }
  if (!planNumber) return;

  await prisma.$transaction(async (tx) => {
    // Never over a number the officer typed meanwhile.
    const changed = await tx.ossgCase.updateMany({
      where: { id: caseId, planNumber: null },
      data: { planNumber },
    });
    if (changed.count === 0) return;
    await tx.ossgCaseEvent.create({
      data: {
        caseId,
        action: "PLAN_NUMBER_READ",
        stage: plan.stage,
        comment: planNumber,
        actorId: actor.id,
        actorName: nameOf(actor),
      },
    });
  });
}
