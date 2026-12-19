/**
 * Regularization plans at the Zonal Officer: reading the coordinates, finding the
 * area, and numbering (ossg/docs/regularization.md).
 */
import { prisma, type Prisma } from "@/ossg/host/db";
import { ConflictError, ForbiddenError, NotFoundError } from "@/ossg/host/http";
import { latestOfEachKind, type DocumentKind } from "@/ossg/domain/documents";
import {
  DOWNLOAD_ROLES,
  FLOWS,
  mayOpen,
  returnTargets,
  STAGE_ROLES,
  UPLOAD_STAGES,
  type CaseDetail,
  CaseService,
  CasePage,
  CasePreview,
  CaseSaved,
  CaseStage,
} from "@/ossg/domain/cases";
import { ringArea, type CrsCode } from "@/ossg/domain/geometry";
import type { Point } from "@/ossg/domain/matching";
import { AREA_ROLES } from "@/ossg/domain/roles";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import {
  changedElsewhere,
  holds,
  invalid,
  nameOf,
} from "@/ossg/server/services/caseRules";
import { lastVerification } from "@/ossg/server/services/caseVerification";
import { listRowsFor } from "@/ossg/server/services/caseListing";
import { caseNarrowing } from "@/ossg/server/services/listFilters";
import { areasOf, officerFor } from "@/ossg/server/services/caseAccess";
import { flagsFor } from "@/ossg/server/services/revocationService";
import { issuePlanNumber } from "@/ossg/server/services/planNumberService";
import {
  numberCorners,
  numberingTransaction,
} from "@/ossg/server/services/registerService";
import { getSetting } from "@/ossg/server/services/settingsService";
import { parcelOnMap } from "@/ossg/server/services/mapService";
import { signatureInUse } from "@/ossg/server/services/signatureService";
import {
  locate,
  matchPreview,
  pathOf,
  readCorners,
  readCornersNoted,
  type CoordinatesInput,
} from "@/ossg/server/services/parcels";

export type { CoordinatesInput };

export const CASE_PAGE_SIZE = 30;

export type NewCaseInput = CoordinatesInput & {
  /** Not asked for: it is read from the plan's PDF when that is added. */
  nameOnPlan?: string;
  location?: string;
  /** What the plan number format asks for. */
  values?: Record<string, string>;
};

const notYours = () =>
  new ConflictError(
    "This place is not in your area. Its Zonal Officer has to prepare the plan."
  );

async function assertZonalFor(
  db: Prisma.TransactionClient,
  actor: OssgActor,
  areaId: string
) {
  if ((await officerFor(db, "ZONAL_OFFICER", areaId)) !== actor.id) {
    throw notYours();
  }
}

/** What numbering would do, without doing it. */
export async function previewCase(
  actor: OssgActor,
  input: CoordinatesInput
): Promise<CasePreview> {
  const { corners, repeats } = readCornersNoted(input.coordinates);
  const area = await locate(input.crs, corners);
  const [formats, officer, areaName, matched] = await Promise.all([
    getSetting("numbering.plan"),
    officerFor(prisma, "ZONAL_OFFICER", area.id),
    pathOf(area.stateId, area.id),
    matchPreview(area.stateId, input, corners),
  ]);
  const format = formats.value.regularization;

  return {
    corners: matched,
    areaSqm: ringArea(corners),
    areaName,
    yours: officer === actor.id,
    asks: format.enabled
      ? format.segments
          .filter((s) => s.enabled && s.type === "OFFICER")
          .map((s) => s.label ?? "")
      : [],
    warnings: repeats,
  };
}

/** Creates the plan and gives its numbers together, or neither. */
export async function createCase(
  actor: OssgActor,
  input: NewCaseInput
): Promise<CaseSaved> {
  const corners = readCorners(input.coordinates);
  const area = await locate(input.crs, corners);

  return numberingTransaction(async (tx) => {
    await assertZonalFor(tx, actor, area.id);
    const created = await tx.ossgCase.create({
      data: {
        stateId: area.stateId,
        nameOnPlan: input.nameOnPlan ?? "",
        location: input.location || null,
        areaId: area.id,
        crs: input.crs,
        corners,
        areaSqm: ringArea(corners),
        createdById: actor.id,
        createdByName: nameOf(actor),
      },
    });
    const numbered = await numberCorners(tx, actor, {
      stateId: area.stateId,
      series: "REGULARIZATION",
      planRef: created.id,
      crs: input.crs,
      corners,
      picks: input.picks,
    });
    const plan = await issuePlanNumber(tx, actor, {
      stateId: area.stateId,
      format: "regularization",
      areaId: area.id,
      planRef: created.id,
      values: input.values ?? {},
    });
    const planNumber = plan?.number ?? null;
    await tx.ossgCase.update({
      where: { id: created.id },
      data: {
        planNumber,
        pillarLabels: numbered.pillars.map((p) => p.label),
      },
    });
    await tx.ossgCaseEvent.create({
      data: {
        caseId: created.id,
        action: "CREATED",
        stage: "ZONAL",
        actorId: actor.id,
        actorName: nameOf(actor),
      },
    });
    await writeAudit(tx, actor, {
      action: "CASE_CREATED",
      entity: "Case",
      entityId: created.id,
      after: {
        nameOnPlan: input.nameOnPlan ?? "",
        planNumber,
        areaId: area.id,
      },
    });
    return {
      id: created.id,
      planNumber,
      pillars: numbered.pillars,
      freed: numbered.freed,
    };
  });
}

/**
 * A new shape for a plan still with the Zonal Officer. Matching pillar numbers
 * stay, new corners are numbered, unused numbers are freed; the plan number
 * stays.
 */
export async function changeCoordinates(
  actor: OssgActor,
  caseId: string,
  input: CoordinatesInput & { version: number }
): Promise<CaseSaved> {
  const corners = readCorners(input.coordinates);
  const area = await locate(input.crs, corners);

  return numberingTransaction(async (tx) => {
    const before = await tx.ossgCase.findUnique({ where: { id: caseId } });
    if (!before) throw new NotFoundError("Plan");
    if (before.stage !== "ZONAL") {
      throw new ConflictError("This plan has left the Zonal Officer.");
    }
    if (area.stateId !== before.stateId) {
      throw invalid("coordinates", "A plan cannot move to another state.");
    }
    // Both the place it was and the place it is now.
    await assertZonalFor(tx, actor, before.areaId);
    await assertZonalFor(tx, actor, area.id);

    const changed = await tx.ossgCase.updateMany({
      where: { id: caseId, version: input.version, stage: "ZONAL" },
      data: {
        areaId: area.id,
        crs: input.crs,
        corners,
        areaSqm: ringArea(corners),
        version: { increment: 1 },
      },
    });
    if (changed.count === 0) {
      throw changedElsewhere();
    }
    const numbered = await numberCorners(tx, actor, {
      stateId: before.stateId,
      series: "REGULARIZATION",
      planRef: caseId,
      crs: input.crs,
      corners,
      picks: input.picks,
    });
    const labels = numbered.pillars.map((p) => p.label);
    await tx.ossgCase.update({
      where: { id: caseId },
      data: { pillarLabels: labels },
    });

    const list = (values: string[]) =>
      [...new Set(values)].join(", ") || "none";
    await tx.ossgCaseEvent.create({
      data: {
        caseId,
        action: "COORDINATES_CHANGED",
        stage: "ZONAL",
        comment: `Kept: ${list(
          numbered.pillars.filter((p) => !p.isNew).map((p) => p.label)
        )}. New: ${list(
          numbered.pillars.filter((p) => p.isNew).map((p) => p.label)
        )}. Freed: ${list(numbered.freed)}.`,
        actorId: actor.id,
        actorName: nameOf(actor),
      },
    });
    await writeAudit(tx, actor, {
      action: "CASE_COORDINATES_CHANGED",
      entity: "Case",
      entityId: caseId,
      before: { corners: before.corners, pillars: before.pillarLabels },
      after: { corners, pillars: labels },
    });
    return {
      id: caseId,
      planNumber: before.planNumber,
      pillars: numbered.pillars,
      freed: numbered.freed,
    };
  });
}

const rowSelect = {
  id: true,
  nameOnPlan: true,
  planNumber: true,
  stage: true,
  returned: true,
  updatedAt: true,
  version: true,
  signed: { select: { id: true } },
  area: { select: { name: true } },
} satisfies Prisma.OssgCaseSelect;

type Row = Prisma.OssgCaseGetPayload<{ select: typeof rowSelect }>;

const rowView = ({ area, updatedAt, stage, ...row }: Row) => ({
  ...row,
  stage: stage as CaseStage,
  areaName: area.name,
  updatedAt: updatedAt.toISOString(),
});

/** What waits for this officer, at whichever stages their roles act on. */
async function waitingFor(actor: OssgActor, service: CaseService) {
  const queues: Prisma.OssgCaseWhereInput[] = [];
  for (const stage of FLOWS[service]) {
    const role = STAGE_ROLES[stage];
    if (!role || !actor.roles.includes(role)) continue;
    queues.push(
      AREA_ROLES.includes(role)
        ? { stage, areaId: { in: await areasOf(prisma, role, actor.id) } }
        : { stage }
    );
  }
  return { service, OR: queues };
}

/** How many plans of a service wait for this officer: the total of their "Waiting for me" list. */
export async function countWaiting(
  actor: OssgActor,
  service: CaseService
): Promise<number> {
  if (!mayOpen(actor.roles, service)) return 0;
  return prisma.ossgCase.count({ where: await waitingFor(actor, service) });
}

export async function listCases(
  actor: OssgActor,
  queue: "waiting" | "all",
  page: number,
  service: CaseService = "REGULARIZATION",
  filter: { q?: string; stage?: CaseStage } = {}
): Promise<CasePage> {
  if (!mayOpen(actor.roles, service)) throw new ForbiddenError();
  // The search narrows what this officer's queue holds; it never reaches past it.
  const where: Prisma.OssgCaseWhereInput = {
    AND: [
      queue === "waiting" ? await waitingFor(actor, service) : { service },
      ...caseNarrowing(filter),
    ],
  };
  const [rows, total] = await Promise.all([
    prisma.ossgCase.findMany({
      where,
      // A queue is worked returned first, then oldest first.
      orderBy:
        queue === "waiting"
          ? [{ returned: "desc" }, { updatedAt: "asc" }]
          : [{ createdAt: "desc" }],
      skip: (page - 1) * CASE_PAGE_SIZE,
      take: CASE_PAGE_SIZE,
      select: rowSelect,
    }),
    prisma.ossgCase.count({ where }),
  ]);
  return {
    rows: await listRowsFor(actor, service, queue, rows.map(rowView)),
    total,
    page,
    pageSize: CASE_PAGE_SIZE,
  };
}

export async function getCase(
  actor: OssgActor,
  caseId: string
): Promise<CaseDetail> {
  const found = await prisma.ossgCase.findUnique({
    where: { id: caseId },
    include: {
      area: { select: { name: true } },
      events: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
      signed: true,
      documents: { orderBy: [{ kind: "desc" }, { version: "desc" }] },
    },
  });
  if (!found) throw new NotFoundError("Plan");
  const { service, stage } = found;
  if (!mayOpen(actor.roles, service)) throw new ForbiddenError();

  // Everything an officer may do belongs to the stage the plan is at.
  const theirs = await holds(prisma, actor, found, stage);
  const first = stage === FLOWS[service][0];
  const signing = theirs && stage === "SURVEYOR_GENERAL";
  const returnTo = theirs ? returnTargets(service, stage) : [];
  const corners = found.corners as unknown as Point[];

  return {
    id: found.id,
    service,
    flags:
      service === "REVOCATION"
        ? await flagsFor({
            stateId: found.stateId,
            caseId: found.id,
            crs: found.crs as CrsCode,
            rows: corners.map((c, i) => ({
              ...c,
              label: found.pillarLabels[i],
            })),
          })
        : [],
    nameOnPlan: found.nameOnPlan,
    planNumber: found.planNumber,
    areaName: await pathOf(found.stateId, found.areaId),
    stage: found.stage,
    returned: found.returned,
    updatedAt: found.updatedAt.toISOString(),
    location: found.location,
    crs: found.crs as CrsCode,
    corners: found.corners as unknown as Point[],
    pillarLabels: found.pillarLabels,
    onMap: parcelOnMap(
      found.crs as CrsCode,
      found.corners as unknown as Point[],
      found.pillarLabels
    ),
    areaSqm: found.areaSqm,
    version: found.version,
    createdByName: found.createdByName,
    createdAt: found.createdAt.toISOString(),
    events: found.events.map((e) => ({
      id: e.id,
      action: e.action,
      stage: e.stage,
      comment: e.comment,
      actorName: e.actorName,
      createdAt: e.createdAt.toISOString(),
    })),
    documents: (actor.roles.includes("SURVEYOR_GENERAL")
      ? latestOfEachKind(found.documents)
      : found.documents
    ).map((d) => ({
      id: d.id,
      kind: d.kind as DocumentKind,
      version: d.version,
      fileName: d.fileName,
      sizeBytes: d.sizeBytes,
      uploadedByName: d.uploadedByName,
      createdAt: d.createdAt.toISOString(),
    })),
    verification: await lastVerification(found),
    can: {
      changeCoordinates: theirs && first,
      changePlanNumber: theirs && first && service === "REVOCATION",
      changeName: theirs && first,
      upload: theirs && UPLOAD_STAGES[service].includes(stage),
      submit: theirs && first,
      approve: theirs && !first && !signing,
      sign: signing,
      returnTo,
    },
    signed: found.signed
      ? {
          signedAt: found.signed.signedAt.toISOString(),
          signatoryName: found.signed.signatoryName,
          verifyUrl: found.signed.verifyUrl,
          canDownload: DOWNLOAD_ROLES[service].some((r) =>
            actor.roles.includes(r)
          ),
        }
      : null,
    hasSignature: !signing || !!(await signatureInUse(actor.id)),
    signNeedsPassword:
      signing && (await getSetting("signing.requirePassword")).value,
    savedComments: returnTo.length
      ? (await getSetting("comments.reusable")).value
      : [],
  };
}
