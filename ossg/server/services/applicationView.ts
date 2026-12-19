/** Turning a stored application into what the surveyor and the officers see. */
import { prisma } from "@/ossg/host/db";
import type { LonLat } from "@/ossg/domain/cases";
import type { PlanValue, PropertyType } from "@/ossg/domain/clearance";
import type { CrsCode } from "@/ossg/domain/geometry";
import type { Point } from "@/ossg/domain/matching";
import type {
  ApplicationDetail,
  ApplicationFileView,
  ApplicationRow,
} from "@/ossg/domain/applicationViews";
import type {
  ApplicationStatus,
  ApprovalRole,
} from "@/ossg/domain/surfboardClearance";
import { OSSG_ROLE_LABELS } from "@/ossg/domain/roles";
import { imageryPlacer, parcelOnMap } from "@/ossg/server/services/mapService";
import { pathOf } from "@/ossg/server/services/parcels";

/** What an application keeps about each plan as it was submitted. */
export type PlanSnapshot = {
  planNumber: string;
  surveyTitle: string;
  planType: string;
  deededArea: string;
  pdfFiles: string[];
  cadFiles: string[];
  fee: { area: number; clearance: number; charting: number };
  /** Whether the corners are the plan's own pillars in order. */
  fromPillars: boolean;
};

const snapshotOf = (value: unknown) => value as PlanSnapshot;

export const NO_ABILITIES: ApplicationDetail["can"] = {
  pay: false,
  delete: false,
  answer: false,
  approveAs: null,
  refusal: null,
  query: false,
  close: false,
  amend: null,
  name: false,
};

const fileViews = (snapshot: PlanSnapshot): ApplicationFileView[] => {
  const base = snapshot.planNumber.replace(/[\\/]/g, "_");
  const of = (kind: "PDF" | "CAD", urls: string[]) =>
    urls.map((url, index) => ({
      kind,
      index,
      name: `${base}-${index + 1}.${(url.split("?")[0].split(".").pop() ?? kind).toLowerCase()}`,
    }));
  return [...of("PDF", snapshot.pdfFiles), ...of("CAD", snapshot.cadFiles)];
};

export async function loadApplication(id: string) {
  return prisma.ossgClearance.findUnique({
    where: { id },
    include: {
      plans: { orderBy: { position: "asc" } },
      queries: { orderBy: { createdAt: "asc" } },
      approvals: { where: { voidedAt: null }, orderBy: { createdAt: "asc" } },
      payments: { orderBy: { verifiedAt: "asc" } },
    },
  });
}

type Loaded = NonNullable<Awaited<ReturnType<typeof loadApplication>>>;

export async function buildDetail(found: Loaded): Promise<ApplicationDetail> {
  const onImagery = await imageryPlacer();
  const areaNames = new Map<string, string>();
  for (const areaId of new Set(found.plans.map((p) => p.areaId))) {
    areaNames.set(areaId, await pathOf(found.stateId!, areaId));
  }
  const approvals = found.approvals.map((a) => ({
    role: a.role as ApprovalRole,
    officerName: a.officerName,
    at: a.createdAt.toISOString(),
  }));
  const layout = found.layoutSnapshot as {
    planNumber: string;
    surveyTitle: string;
    ring: LonLat[];
  } | null;

  return {
    id: found.id,
    status: found.status as ApplicationStatus,
    number: found.number,
    submittedAt: found.submittedAt?.toISOString() ?? null,
    approvedAt: found.approvedAt?.toISOString() ?? null,
    createdAt: found.createdAt.toISOString(),
    closedReason: found.closedReason,
    version: found.version,
    surveyorName: found.surveyorName,
    surveyorEmail: found.surveyorEmail,
    surconNumber: found.surconNumber,
    fees: {
      clearance: found.clearanceFee ?? 0,
      charting: found.chartingFee ?? 0,
      total: (found.clearanceFee ?? 0) + (found.chartingFee ?? 0),
    },
    paid: found.payments.reduce((sum, p) => sum + p.amountPaid, 0),
    plans: found.plans.map((plan) => {
      const snapshot = snapshotOf(plan.snapshot);
      const corners = plan.corners as unknown as Point[];
      return {
        id: plan.id,
        position: plan.position,
        surfboardPlanId: plan.surfboardPlanId,
        propertyType: plan.propertyType as PropertyType,
        values: plan.values as PlanValue[],
        crs: plan.crs as CrsCode,
        corners,
        areaSqm: plan.areaSqm,
        areaName: areaNames.get(plan.areaId) ?? "",
        deededArea: snapshot.deededArea,
        surveyTitle: snapshot.surveyTitle,
        originalPlanNumber: snapshot.planNumber,
        planNumber: plan.planNumber,
        nameOnPlan: plan.nameOnPlan,
        pillarLabels: plan.pillarLabels,
        ring: parcelOnMap(plan.crs as CrsCode, corners, plan.pillarLabels).ring,
        onImagery: onImagery(plan.crs as CrsCode, corners),
        fee: snapshot.fee,
        files: fileViews(snapshot),
      };
    }),
    layout: layout
      ? {
          planId: found.layoutPlanId,
          planNumber: layout.planNumber,
          surveyTitle: layout.surveyTitle,
          ring: layout.ring.length ? layout.ring : null,
        }
      : null,
    queries: found.queries.map((q) => ({
      id: q.id,
      raisedBy:
        OSSG_ROLE_LABELS[q.raisedByRole as keyof typeof OSSG_ROLE_LABELS] ??
        q.raisedByRole,
      officerName: q.officerName,
      text: q.text,
      createdAt: q.createdAt.toISOString(),
      answeredAt: q.answeredAt?.toISOString() ?? null,
      answerText: q.answerText,
    })),
    approvals,
    chartingSkipped:
      found.status === "APPROVED" &&
      !approvals.some((a) => a.role === "CLEARANCE_CHARTING"),
    can: { ...NO_ABILITIES },
    resultUrl: null,
  };
}

type RowSource = Loaded;

export function toRow(found: RowSource): ApplicationRow {
  return {
    id: found.id,
    status: found.status as ApplicationStatus,
    number: found.number,
    surveyorName: found.surveyorName,
    surconNumber: found.surconNumber,
    plans: found.plans.length,
    total: (found.clearanceFee ?? 0) + (found.chartingFee ?? 0),
    date: (found.submittedAt ?? found.createdAt).toISOString(),
    planNumbers: found.plans.map(
      (p) => p.planNumber ?? snapshotOf(p.snapshot).planNumber
    ),
  };
}

/** A transaction that calls Surfboard before it ends has to wait longer than Prisma's default five seconds. */
export const CALLS_SURFBOARD = { maxWait: 10_000, timeout: 40_000 } as const;
