/**
 * A direct Clearance being prepared: the surveyor, the plans and the lists
 * (ossg/docs/clearance.md). Files are in clearanceFileService, approval in
 * clearanceApproval.
 */
import { prisma, type Prisma } from "@/ossg/host/db";
import { removeFile } from "@/ossg/host/storage";
import { surveyorBySurcon } from "@/ossg/host/surveyors";
import {
  consumeRateLimit,
  NotFoundError,
  RateLimitError,
} from "@/ossg/host/http";
import type { CasePreview } from "@/ossg/domain/cases";
import {
  FORMAT_OF_PROPERTY,
  MAX_CLEARANCE_PLANS,
  mayAmendApproved,
  missingForApproval,
  type ClearanceDetail,
  type ClearanceFileKind,
  type ClearanceFileView,
  type ClearancePage,
  type ClearanceReport,
  type ClearanceStatus,
  type PlanValue,
  type PropertyType,
  type SurveyorDetails,
  type SurveyorFound,
} from "@/ossg/domain/clearance";
import { ringArea, type CrsCode } from "@/ossg/domain/geometry";
import type { Point } from "@/ossg/domain/matching";
import { planNumberText } from "@/ossg/domain/numbering";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import { invalid, nameOf } from "@/ossg/server/services/caseRules";
import {
  changedDraft,
  findDraft,
  findReadable,
  mustClearDirectly,
  touchDraft,
} from "@/ossg/server/services/clearanceAccess";
import { imageryPlacer, parcelOnMap } from "@/ossg/server/services/mapService";
import {
  locate,
  matchPreview,
  pathOf,
  readCorners,
  readCornersNoted,
  type CoordinatesInput,
} from "@/ossg/server/services/parcels";
import { getSetting } from "@/ossg/server/services/settingsService";
import { clearanceSearch } from "@/ossg/server/services/listFilters";

export const CLEARANCE_PAGE_SIZE = 30;

export type PlanInput = CoordinatesInput & {
  propertyType: PropertyType;
  values?: Record<string, string>;
};

/** Fills in what Surfboard knows. Logged, and limited so it cannot be trawled. */
export async function lookupSurveyor(
  actor: OssgActor,
  surconNumber: string
): Promise<SurveyorFound | null> {
  mustClearDirectly(actor);
  const allowed = await consumeRateLimit(`ossg-surcon:${actor.id}`, undefined, {
    max: 30,
  });
  if (!allowed) throw new RateLimitError();
  const found = await surveyorBySurcon(surconNumber);
  await prisma.$transaction((tx) =>
    writeAudit(tx, actor, {
      action: "SURCON_LOOKUP",
      entity: "Surveyor",
      entityId: surconNumber,
      after: { found: !!found },
    })
  );
  return found;
}

export async function createClearance(
  actor: OssgActor,
  details: SurveyorDetails
) {
  mustClearDirectly(actor);
  return prisma.$transaction(async (tx) => {
    const created = await tx.ossgClearance.create({
      data: {
        ...details,
        createdById: actor.id,
        createdByName: nameOf(actor),
      },
    });
    await writeAudit(tx, actor, {
      action: "CLEARANCE_STARTED",
      entity: "Clearance",
      entityId: created.id,
      after: { surconNumber: details.surconNumber },
    });
    return { id: created.id };
  });
}

export async function updateSurveyor(
  actor: OssgActor,
  id: string,
  details: SurveyorDetails
) {
  await prisma.$transaction(async (tx) => {
    await findDraft(actor, id, tx);
    await touchDraft(tx, id, details);
  });
}

/** A mistyped SURCON number on an approved Clearance: its officer or the Super Admin. */
export async function correctSurcon(
  actor: OssgActor,
  id: string,
  surconNumber: string
) {
  await findReadable(actor, id);
  await prisma.$transaction(async (tx) => {
    const before = await tx.ossgClearance.findUniqueOrThrow({
      where: { id },
      select: { surconNumber: true, createdById: true, status: true },
    });
    if (before.status !== "APPROVED") throw changedDraft();
    if (before.createdById !== actor.id && !actor.isSuperAdmin) {
      throw invalid(
        "surconNumber",
        "Only the officer who made it, or the Super Admin, may correct this."
      );
    }
    await tx.ossgClearance.update({ where: { id }, data: { surconNumber } });
    await writeAudit(tx, actor, {
      action: "CLEARANCE_SURCON_CORRECTED",
      entity: "Clearance",
      entityId: id,
      before: { surconNumber: before.surconNumber },
      after: { surconNumber },
    });
  });
}

const removeAll = (files: { key: string }[]) =>
  Promise.allSettled(files.map((f) => removeFile(f.key)));

/** Throws a draft away. Nothing was numbered, so nothing is lost but the files. */
export async function discardClearance(actor: OssgActor, id: string) {
  const files = await prisma.$transaction(async (tx) => {
    await findDraft(actor, id, tx);
    const held = await tx.ossgClearanceFile.findMany({
      where: { clearanceId: id },
      select: { key: true },
    });
    await touchDraft(tx, id);
    await tx.ossgClearance.delete({ where: { id } });
    await writeAudit(tx, actor, {
      action: "CLEARANCE_DISCARDED",
      entity: "Clearance",
      entityId: id,
    });
    return held;
  });
  await removeAll(files);
}

export async function asked(propertyType: PropertyType) {
  const formats = await getSetting("numbering.plan");
  const format = formats.value[FORMAT_OF_PROPERTY[propertyType]];
  return {
    format,
    asks: format.enabled
      ? format.segments
          .filter((s) => s.enabled && s.type === "OFFICER")
          .map((s) => s.label ?? "")
      : [],
  };
}

/** What each property type's plan number asks the officer for. */
export async function askedAll(): Promise<Record<PropertyType, string[]>> {
  const [plot, apartment] = await Promise.all([
    asked("PLOT"),
    asked("APARTMENT"),
  ]);
  return { PLOT: plot.asks, APARTMENT: apartment.asks };
}

/** What adding this plan would give, without saving it. */
export async function previewPlan(
  actor: OssgActor,
  input: PlanInput
): Promise<CasePreview> {
  mustClearDirectly(actor);
  const { corners, repeats } = readCornersNoted(input.coordinates);
  const area = await locate(input.crs, corners);
  const [{ asks }, areaName, matched] = await Promise.all([
    asked(input.propertyType),
    pathOf(area.stateId, area.id),
    matchPreview(area.stateId, input, corners),
  ]);
  return {
    corners: matched,
    areaSqm: ringArea(corners),
    areaName,
    // Clearance Officers have no areas.
    yours: true,
    asks,
    warnings: [
      ...repeats,
      ...(matched.every((c) => c.match.kind === "registered")
        ? [
            "Every corner already has a pillar number. Check this parcel has not been cleared before.",
          ]
        : []),
    ],
  };
}

export async function addPlan(actor: OssgActor, id: string, input: PlanInput) {
  await findDraft(actor, id);
  const corners = readCorners(input.coordinates);
  const area = await locate(input.crs, corners);
  const { format, asks } = await asked(input.propertyType);
  const values = asks.map((label) => ({
    label,
    value: (input.values?.[label] ?? "").trim(),
  }));
  if (format.enabled) {
    // Only what the officer typed: missing abbreviations are said at approval.
    const text = planNumberText(format.segments, {
      state: "X",
      area: "X",
      counter: 1,
      values: Object.fromEntries(values.map((v) => [v.label, v.value])),
    });
    if (!text.ok) throw invalid("values", text.problems[0]);
  }
  const matched = await matchPreview(area.stateId, input, corners);
  const unpicked = matched.findIndex((c) => c.match.kind === "ambiguous");
  if (unpicked >= 0) {
    throw invalid("coordinates", `Pick a pillar for corner ${unpicked + 1}.`);
  }

  return prisma.$transaction(async (tx) => {
    const draft = await findDraft(actor, id, tx);
    if (draft.stateId && draft.stateId !== area.stateId) {
      throw invalid("coordinates", "Every plan must be in the same state.");
    }
    // First, so two additions at once cannot take the same place.
    await touchDraft(tx, id, { stateId: area.stateId });
    const count = await tx.ossgClearancePlan.count({
      where: { clearanceId: id },
    });
    if (count >= MAX_CLEARANCE_PLANS) {
      throw invalid(
        "coordinates",
        `One Clearance takes at most ${MAX_CLEARANCE_PLANS} plans.`
      );
    }
    const plan = await tx.ossgClearancePlan.create({
      data: {
        clearanceId: id,
        position: count + 1,
        propertyType: input.propertyType,
        values,
        crs: input.crs,
        corners,
        picks: input.picks,
        areaSqm: ringArea(corners),
        areaId: area.id,
      },
    });
    await writeAudit(tx, actor, {
      action: "CLEARANCE_PLAN_ADDED",
      entity: "Clearance",
      entityId: id,
      after: { planId: plan.id, areaSqm: plan.areaSqm },
    });
    return { id: plan.id };
  });
}

export async function removePlan(actor: OssgActor, id: string, planId: string) {
  const files = await prisma.$transaction(async (tx) => {
    await findDraft(actor, id, tx);
    await touchDraft(tx, id);
    const plan = await tx.ossgClearancePlan.findFirst({
      where: { id: planId, clearanceId: id },
      include: { files: { select: { key: true } } },
    });
    if (!plan) throw new NotFoundError("Plan");
    await tx.ossgClearancePlan.delete({ where: { id: planId } });
    // The ones after it move up, lowest first, so no place is taken twice.
    const later = await tx.ossgClearancePlan.findMany({
      where: { clearanceId: id, position: { gt: plan.position } },
      orderBy: { position: "asc" },
      select: { id: true, position: true },
    });
    for (const next of later) {
      await tx.ossgClearancePlan.update({
        where: { id: next.id },
        data: { position: next.position - 1 },
      });
    }
    await writeAudit(tx, actor, {
      action: "CLEARANCE_PLAN_REMOVED",
      entity: "Clearance",
      entityId: id,
      before: { planId, corners: plan.corners },
    });
    return plan.files;
  });
  await removeAll(files);
}

type FileRow = Prisma.OssgClearanceFileGetPayload<object>;

const fileView = (f: FileRow): ClearanceFileView => ({
  id: f.id,
  kind: f.kind as ClearanceFileKind,
  version: f.version,
  fileName: f.fileName,
  sizeBytes: f.sizeBytes,
  uploadedByName: f.uploadedByName,
  createdAt: f.createdAt.toISOString(),
});

export async function getClearance(
  actor: OssgActor,
  id: string
): Promise<ClearanceDetail> {
  await findReadable(actor, id);
  return clearanceDetail(id, actor);
}

/**
 * A direct Clearance as the screens and the Result sheet show it. `actor` only
 * decides what the viewer may do (`can`); with none, nothing is offered. The
 * caller has already checked who may read it.
 */
export async function clearanceDetail(
  id: string,
  actor: OssgActor | null
): Promise<ClearanceDetail> {
  const found = await prisma.ossgClearance.findUniqueOrThrow({
    where: { id },
    include: {
      plans: { orderBy: { position: "asc" } },
      files: { orderBy: [{ kind: "desc" }, { version: "desc" }] },
    },
  });
  const draft = found.status === "DRAFT";
  const filesOf = (planId: string | null) =>
    found.files.filter((f) => f.planId === planId).map(fileView);
  const onImagery = await imageryPlacer();
  const plans = await Promise.all(
    found.plans.map(async (plan) => {
      const corners = plan.corners as unknown as Point[];
      return {
        id: plan.id,
        position: plan.position,
        propertyType: plan.propertyType as PropertyType,
        values: plan.values as PlanValue[],
        crs: plan.crs as CrsCode,
        corners,
        areaSqm: plan.areaSqm,
        areaName: await pathOf(found.stateId!, plan.areaId),
        pillarLabels: plan.pillarLabels,
        planNumber: plan.planNumber,
        nameOnPlan: plan.nameOnPlan,
        allKnown: plan.allKnown,
        linked: plan.surfboardPlanId !== null,
        onMap: parcelOnMap(plan.crs as CrsCode, corners, plan.pillarLabels),
        onImagery: onImagery(plan.crs as CrsCode, corners),
        files: filesOf(plan.id),
      };
    })
  );
  const receipts = filesOf(null);

  return {
    id: found.id,
    status: found.status as ClearanceStatus,
    number: found.number,
    version: found.version,
    createdByName: found.createdByName,
    createdAt: found.createdAt.toISOString(),
    approvedAt: found.approvedAt?.toISOString() ?? null,
    surconNumber: found.surconNumber,
    surveyorName: found.surveyorName,
    surveyorEmail: found.surveyorEmail,
    surveyorCompany: found.surveyorCompany,
    surveyorPhone: found.surveyorPhone,
    fees:
      found.clearanceFee === null || found.chartingFee === null
        ? null
        : { clearance: found.clearanceFee, charting: found.chartingFee },
    receipts,
    plans,
    missing: draft
      ? missingForApproval({
          hasReceipt: receipts.length > 0,
          plans: plans.map((p) => ({
            position: p.position,
            kinds: p.files.map((f) => f.kind),
            nameOnPlan: p.nameOnPlan,
          })),
        })
      : [],
    can: {
      edit: draft,
      correctSurcon:
        !draft &&
        !!actor &&
        (found.createdById === actor.id || actor.isSuperAdmin),
      amend:
        !draft && !!actor && mayAmendApproved(actor)
          ? { asks: await askedAll() }
          : null,
    },
  };
}

/** The officer's own drafts first, then every approved direct Clearance. */
export async function listClearances(
  actor: OssgActor,
  page: number,
  filter: { q?: string; status?: ClearanceStatus } = {}
): Promise<ClearancePage> {
  mustClearDirectly(actor);
  const where: Prisma.OssgClearanceWhereInput = {
    AND: [
      {
        source: "DIRECT",
        OR: [{ status: "APPROVED" }, { createdById: actor.id }],
      },
      ...(filter.status ? [{ status: filter.status }] : []),
      ...clearanceSearch(filter.q),
    ],
  };
  const [rows, total] = await Promise.all([
    prisma.ossgClearance.findMany({
      where,
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      skip: (page - 1) * CLEARANCE_PAGE_SIZE,
      take: CLEARANCE_PAGE_SIZE,
      include: { _count: { select: { plans: true } } },
    }),
    prisma.ossgClearance.count({ where }),
  ]);
  return {
    total,
    page,
    pageSize: CLEARANCE_PAGE_SIZE,
    rows: rows.map((r) => ({
      id: r.id,
      status: r.status as ClearanceStatus,
      number: r.number,
      surconNumber: r.surconNumber,
      surveyorName: r.surveyorName,
      plans: r._count.plans,
      createdByName: r.createdByName,
      date: (r.approvedAt ?? r.updatedAt).toISOString(),
    })),
  };
}

/** For the Super Admin (the route checks): every direct Clearance, newest first. */
export async function clearanceReport(page: number): Promise<ClearanceReport> {
  const where = { status: "APPROVED", source: "DIRECT" } as const;
  const [rows, total] = await Promise.all([
    prisma.ossgClearance.findMany({
      where,
      orderBy: [{ approvedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * CLEARANCE_PAGE_SIZE,
      take: CLEARANCE_PAGE_SIZE,
      include: {
        plans: {
          select: { areaSqm: true, allKnown: true, surfboardPlanId: true },
        },
        files: {
          where: { kind: "RECEIPT" },
          orderBy: { version: "desc" },
          take: 1,
          select: { id: true, fileName: true },
        },
      },
    }),
    prisma.ossgClearance.count({ where }),
  ]);
  return {
    total,
    page,
    pageSize: CLEARANCE_PAGE_SIZE,
    rows: rows.map((r) => ({
      id: r.id,
      number: r.number!,
      approvedAt: r.approvedAt!.toISOString(),
      officer: r.createdByName,
      surconNumber: r.surconNumber,
      surveyorName: r.surveyorName,
      plans: r.plans.length,
      areaSqm: r.plans.reduce((sum, p) => sum + p.areaSqm, 0),
      clearanceFee: r.clearanceFee!,
      chartingFee: r.chartingFee!,
      receipt: r.files[0] ?? null,
      allKnownPlans: r.plans.filter((p) => p.allKnown).length,
      linkedPlans: r.plans.filter((p) => p.surfboardPlanId).length,
    })),
  };
}
